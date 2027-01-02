/*
Copyright 2026.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package controller

import (
	"context"
	"fmt"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/client-go/kubernetes/scheme"
	"sigs.k8s.io/controller-runtime/pkg/client"

	quartermasterv1alpha1 "github.com/Epic-Breakfast-Productions/OpenQuarterMaster/deployment/Kubernetes/operator-go/api/v1alpha1"
)

var _ = Describe("QuarterMaster controller — declarative plugin sync", func() {
	const instanceName = "declarative-instance"
	var (
		ctx context.Context
		qmR *QuarterMasterReconciler
		qm  *quartermasterv1alpha1.QuarterMaster
	)

	newQM := func(name string, plugins ...quartermasterv1alpha1.PluginSpec) *quartermasterv1alpha1.QuarterMaster {
		instance := &quartermasterv1alpha1.QuarterMaster{
			ObjectMeta: metav1.ObjectMeta{Name: name, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.QuarterMasterSpec{
				Version: version100,
				Dependencies: quartermasterv1alpha1.DependenciesSpec{
					Keycloak: quartermasterv1alpha1.KeycloakDependency{
						BaseURL:  "https://keycloak.example.com",
						ClientID: "oqm",
					},
				},
				Plugins: plugins,
			},
		}
		Expect(k8sClient.Create(ctx, instance)).To(Succeed())
		return instance
	}

	BeforeEach(func() {
		ctx = context.Background()
		qmR = &QuarterMasterReconciler{Client: k8sClient, Scheme: scheme.Scheme}
		qm = newQM(instanceName,
			quartermasterv1alpha1.PluginSpec{Name: pluginStoragotchi, Enabled: true},
			quartermasterv1alpha1.PluginSpec{Name: pluginDisabled, Enabled: false},
		)
	})

	AfterEach(func() {
		pluginList := &quartermasterv1alpha1.OQMPluginList{}
		if err := k8sClient.List(ctx, pluginList, client.InNamespace(testNamespace)); err == nil {
			for i := range pluginList.Items {
				cr := pluginList.Items[i].DeepCopy()
				if len(cr.Finalizers) > 0 {
					cr.Finalizers = nil
					_ = k8sClient.Update(ctx, cr)
				}
				_ = k8sClient.Delete(ctx, cr)
			}
		}
		// Capture the cleanup error so an ineffective DeleteAllOf is visible
		// instead of causing a confusing "already exists" in the next spec.
		// InNamespace is required: cluster-wide collection DELETE is not
		// supported for namespaced resources.
		if err := k8sClient.DeleteAllOf(ctx, &quartermasterv1alpha1.QuarterMaster{}, client.InNamespace(testNamespace)); err != nil {
			Fail(fmt.Sprintf("cleanup DeleteAllOf(QuarterMaster) failed: %v", err))
		}
	})

	It("creates OQMPlugin CRs for enabled plugins, with ownerRefs, and skips disabled ones", func() {
		reconcileQuarterMaster(ctx, qmR, qm.Name)

		created := &quartermasterv1alpha1.OQMPlugin{}
		key := types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}
		Expect(k8sClient.Get(ctx, key, created)).To(Succeed())
		Expect(created.Spec.Plugin).To(Equal(pluginStoragotchi))
		Expect(created.Spec.InstanceRef.Name).To(Equal(instanceName))
		Expect(created.OwnerReferences).To(HaveLen(1))
		Expect(created.OwnerReferences[0].UID).To(Equal(qm.UID))
		Expect(*created.OwnerReferences[0].Controller).To(BeTrue())

		// Disabled plugin gets no CR.
		disabled := &quartermasterv1alpha1.OQMPlugin{}
		err := k8sClient.Get(ctx, types.NamespacedName{Name: pluginDisabled, Namespace: testNamespace}, disabled)
		Expect(err).To(HaveOccurred())

		// Reconciling again is idempotent: still exactly one CR.
		reconcileQuarterMaster(ctx, qmR, qm.Name)
		list := &quartermasterv1alpha1.OQMPluginList{}
		Expect(k8sClient.List(ctx, list, client.InNamespace(testNamespace))).To(Succeed())
		Expect(list.Items).To(HaveLen(1))
	})

	It("adopts an imperatively-created CR so both styles work (§4.2)", func() {
		// User creates the plugin CR by hand first (no ownerRefs yet).
		manual := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginManual, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginManual,
				Version:     "2.0.0",
			},
		}
		Expect(k8sClient.Create(ctx, manual)).To(Succeed())

		// Then list it declaratively on the instance.
		current := &quartermasterv1alpha1.QuarterMaster{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(qm), current)).To(Succeed())
		current.Spec.Plugins = append(current.Spec.Plugins,
			quartermasterv1alpha1.PluginSpec{Name: pluginManual, Enabled: true})
		Expect(k8sClient.Update(ctx, current)).To(Succeed())
		reconcileQuarterMaster(ctx, qmR, qm.Name)

		adopted := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginManual, Namespace: testNamespace}, adopted)).To(Succeed())
		Expect(adopted.OwnerReferences).To(HaveLen(1))
		Expect(adopted.OwnerReferences[0].UID).To(Equal(current.UID))
		// Spec left untouched by adoption.
		Expect(adopted.Spec.Version).To(Equal("2.0.0"))
	})

	It("never hijacks a CR attached to a different instance", func() {
		other := newQM(instanceOther)
		conflict := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginConflict, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceOther},
				Plugin:      pluginConflict,
				Version:     version100,
			},
		}
		Expect(k8sClient.Create(ctx, conflict)).To(Succeed())

		// List it on both instances.
		current := &quartermasterv1alpha1.QuarterMaster{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(qm), current)).To(Succeed())
		current.Spec.Plugins = append(current.Spec.Plugins,
			quartermasterv1alpha1.PluginSpec{Name: pluginConflict, Enabled: true})
		Expect(k8sClient.Update(ctx, current)).To(Succeed())
		reconcileQuarterMaster(ctx, qmR, qm.Name)

		// The CR keeps pointing at its original instance.
		unchanged := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginConflict, Namespace: testNamespace}, unchanged)).To(Succeed())
		Expect(unchanged.Spec.InstanceRef.Name).To(Equal(instanceOther))

		// The owning instance adopts it instead.
		reconcileQuarterMaster(ctx, qmR, other.Name)
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginConflict, Namespace: testNamespace}, unchanged)).To(Succeed())
		Expect(unchanged.OwnerReferences).To(HaveLen(1))
		Expect(unchanged.OwnerReferences[0].UID).To(Equal(other.UID))
	})

	It("deletes CRs removed from spec.plugins but keeps user-owned ones", func() {
		reconcileQuarterMaster(ctx, qmR, qm.Name)

		// Remove storagotchi from the declarative list.
		current := &quartermasterv1alpha1.QuarterMaster{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(qm), current)).To(Succeed())
		current.Spec.Plugins = []quartermasterv1alpha1.PluginSpec{
			{Name: pluginDisabled, Enabled: false},
		}
		Expect(k8sClient.Update(ctx, current)).To(Succeed())
		reconcileQuarterMaster(ctx, qmR, qm.Name)

		gone := &quartermasterv1alpha1.OQMPlugin{}
		err := k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, gone)
		Expect(err).To(HaveOccurred(), "operator-owned CR should be deleted with the list entry")

		// A user-owned CR (no ownerRefs) not in the list is left alone.
		userOwned := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginUserOwned, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginUserOwned,
				Version:     version100,
			},
		}
		Expect(k8sClient.Create(ctx, userOwned)).To(Succeed())
		reconcileQuarterMaster(ctx, qmR, qm.Name)
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginUserOwned, Namespace: testNamespace}, &quartermasterv1alpha1.OQMPlugin{})).To(Succeed())
	})
})
