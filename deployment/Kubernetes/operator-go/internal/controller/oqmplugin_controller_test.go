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

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/errors"
	meta "k8s.io/apimachinery/pkg/api/meta"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/client-go/kubernetes/scheme"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"

	quartermasterv1alpha1 "github.com/Epic-Breakfast-Productions/OpenQuarterMaster/deployment/Kubernetes/operator-go/api/v1alpha1"
)

// envtest runs without garbage collection or kube-scheduler, so tests drive
// the reconcilers directly and clean up explicitly.
func reconcilePlugin(ctx context.Context, r *OQMPluginReconciler, name string) {
	req := ctrl.Request{NamespacedName: types.NamespacedName{Name: name, Namespace: testNamespace}}
	_, err := r.Reconcile(ctx, req)
	Expect(err).NotTo(HaveOccurred())
}

func reconcileQuarterMaster(ctx context.Context, r *QuarterMasterReconciler, name string) {
	req := ctrl.Request{NamespacedName: types.NamespacedName{Name: name, Namespace: testNamespace}}
	_, err := r.Reconcile(ctx, req)
	Expect(err).NotTo(HaveOccurred())
}

var _ = Describe("OQMPlugin controller", func() {
	const (
		instanceName = "plugin-instance-a"
		registry     = "docker.io/ebprod"
	)
	var (
		ctx     context.Context
		pluginR *OQMPluginReconciler
	)

	newInstance := func(name, imageRegistry string) {
		qm := &quartermasterv1alpha1.QuarterMaster{
			ObjectMeta: metav1.ObjectMeta{Name: name, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.QuarterMasterSpec{
				Version:       version100,
				ImageRegistry: imageRegistry,
				Dependencies: quartermasterv1alpha1.DependenciesSpec{
					Keycloak: quartermasterv1alpha1.KeycloakDependency{
						BaseURL:  "https://keycloak.example.com",
						ClientID: "oqm",
					},
				},
			},
		}
		Expect(k8sClient.Create(ctx, qm)).To(Succeed())
	}

	BeforeEach(func() {
		ctx = context.Background()
		pluginR = &OQMPluginReconciler{Client: k8sClient, Scheme: scheme.Scheme}
		newInstance(instanceName, registry)
	})

	AfterEach(func() {
		// Remove finalizers first so CR deletion completes, then drop
		// everything this suite created (envtest has no GC controllers).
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
		// InNamespace is required: cluster-wide collection DELETE is not
		// supported for namespaced resources (it 404s and leaks the objects).
		_ = k8sClient.DeleteAllOf(ctx, &appsv1.Deployment{}, client.InNamespace(testNamespace), client.MatchingLabels{labelManagedBy: managedByLabel})
		_ = k8sClient.DeleteAllOf(ctx, &corev1.Service{}, client.InNamespace(testNamespace), client.MatchingLabels{labelManagedBy: managedByLabel})
		_ = k8sClient.DeleteAllOf(ctx, &corev1.ConfigMap{}, client.InNamespace(testNamespace), client.MatchingLabels{labelManagedBy: managedByLabel})
		_ = k8sClient.DeleteAllOf(ctx, &quartermasterv1alpha1.QuarterMaster{}, client.InNamespace(testNamespace))
	})

	It("creates the plugin workload owned by the CR, labelled per §4.1, and reports attached", func() {
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginStoragotchi, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginStoragotchi,
				Version:     version120,
				Config:      &runtime.RawExtension{Raw: []byte(`{"greeting":"hello"}`)},
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		// Finalizer added for deletion cleanup.
		updated := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), updated)).To(Succeed())
		Expect(updated.Finalizers).To(ContainElement(pluginFinalizer))

		// Deployment: right image (resolved from instance registry), owned
		// by the plugin CR, labelled per design §4.1.
		dep := &appsv1.Deployment{}
		depKey := types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}
		Expect(k8sClient.Get(ctx, depKey, dep)).To(Succeed())
		Expect(dep.Spec.Template.Spec.Containers).To(HaveLen(1))
		Expect(dep.Spec.Template.Spec.Containers[0].Image).To(Equal(registry + "/oqm-plugin-storagotchi:1.2.0"))
		Expect(dep.OwnerReferences).To(HaveLen(1))
		Expect(dep.OwnerReferences[0].UID).To(Equal(updated.UID))
		Expect(*dep.OwnerReferences[0].Controller).To(BeTrue())
		Expect(dep.Labels).To(Equal(map[string]string{
			labelManagedBy: managedByLabel,
			labelName:      pluginStoragotchi,
			labelPartOf:    instanceName,
		}))

		// Opaque config lands in a ConfigMap mounted by the deployment.
		cm := &corev1.ConfigMap{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: "storagotchi-config", Namespace: testNamespace}, cm)).To(Succeed())
		Expect(cm.Data).To(HaveKeyWithValue("config", `{"greeting":"hello"}`))

		// Service on the conventional plugin port.
		svc := &corev1.Service{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, svc)).To(Succeed())
		Expect(svc.Spec.Ports).To(HaveLen(1))
		Expect(svc.Spec.Ports[0].Port).To(BeNumerically("==", int32(pluginServicePort)))

		// Status: attached, observedVersion tracked, Ready condition.
		Expect(updated.Status.Attached).To(BeTrue())
		Expect(updated.Status.ObservedVersion).To(Equal(version120))
		ready := meta.FindStatusCondition(updated.Status.Conditions, "Ready")
		Expect(ready).NotTo(BeNil())
		Expect(ready.Status).To(Equal(metav1.ConditionTrue))
		Expect(ready.Reason).To(Equal("Attached"))
	})

	It("prefers an explicit spec.image override over registry resolution", func() {
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginCustom, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginCustom,
				Version:     "9.9.9",
				Image:       "registry.example.com/custom:9.9.9",
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		dep := &appsv1.Deployment{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginCustom, Namespace: testNamespace}, dep)).To(Succeed())
		Expect(dep.Spec.Template.Spec.Containers[0].Image).To(Equal("registry.example.com/custom:9.9.9"))
	})

	It("upgrades independently via its own version field (§6.4)", func() {
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginStoragotchi, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginStoragotchi,
				Version:     version120,
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		// Bump only this plugin's version; the instance is untouched.
		current := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		current.Spec.Version = "1.3.0"
		Expect(k8sClient.Update(ctx, current)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		dep := &appsv1.Deployment{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, dep)).To(Succeed())
		Expect(dep.Spec.Template.Spec.Containers[0].Image).To(Equal(registry + "/oqm-plugin-storagotchi:1.3.0"))

		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		Expect(current.Status.ObservedVersion).To(Equal("1.3.0"))
	})

	It("stays unattached with ImageUnresolved until image or version is resolvable (§7, no catalog)", func() {
		newInstance("bare-instance", "")
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginBare, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: "bare-instance"},
				Plugin:      pluginBare,
				Version:     "0.1.0",
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		current := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		Expect(current.Status.Attached).To(BeFalse())
		ready := meta.FindStatusCondition(current.Status.Conditions, "Ready")
		Expect(ready).NotTo(BeNil())
		Expect(ready.Status).To(Equal(metav1.ConditionFalse))
		Expect(ready.Reason).To(Equal("ImageUnresolved"))

		// No workloads until the image resolves.
		dep := &appsv1.Deployment{}
		err := k8sClient.Get(ctx, types.NamespacedName{Name: pluginBare, Namespace: testNamespace}, dep)
		Expect(errors.IsNotFound(err)).To(BeTrue())

		// Setting an explicit override attaches it.
		current.Spec.Image = "registry.example.com/bare:0.1.0"
		Expect(k8sClient.Update(ctx, current)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		Expect(current.Status.Attached).To(BeTrue())
	})

	It("detaches (Ready=False, attached=false) when the referenced instance is gone, and re-attaches when it returns", func() {
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginStoragotchi, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginStoragotchi,
				Version:     version120,
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		// Instance deleted: plugin detaches but keeps its workloads.
		Expect(k8sClient.Delete(ctx, &quartermasterv1alpha1.QuarterMaster{
			ObjectMeta: metav1.ObjectMeta{Name: instanceName, Namespace: testNamespace},
		})).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		current := &quartermasterv1alpha1.OQMPlugin{}
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		Expect(current.Status.Attached).To(BeFalse())
		ready := meta.FindStatusCondition(current.Status.Conditions, "Ready")
		Expect(ready).NotTo(BeNil())
		Expect(ready.Reason).To(Equal("InstanceNotFound"))

		dep := &appsv1.Deployment{}
		Expect(k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, dep)).To(Succeed())

		// Instance returns: plugin re-attaches.
		newInstance(instanceName, registry)
		reconcilePlugin(ctx, pluginR, plugin.Name)
		Expect(k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)).To(Succeed())
		Expect(current.Status.Attached).To(BeTrue())
	})

	It("removes workloads and the CR on deletion via the finalizer", func() {
		plugin := &quartermasterv1alpha1.OQMPlugin{
			ObjectMeta: metav1.ObjectMeta{Name: pluginStoragotchi, Namespace: testNamespace},
			Spec: quartermasterv1alpha1.OQMPluginSpec{
				InstanceRef: quartermasterv1alpha1.PluginInstanceRef{Name: instanceName},
				Plugin:      pluginStoragotchi,
				Version:     version120,
			},
		}
		Expect(k8sClient.Create(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		// Deletion sets deletionTimestamp (finalizer present); the CR stays
		// until the reconciler removes the finalizer.
		Expect(k8sClient.Delete(ctx, plugin)).To(Succeed())
		reconcilePlugin(ctx, pluginR, plugin.Name)

		current := &quartermasterv1alpha1.OQMPlugin{}
		err := k8sClient.Get(ctx, client.ObjectKeyFromObject(plugin), current)
		Expect(errors.IsNotFound(err)).To(BeTrue(), "CR should be fully deleted once the finalizer is released")

		// Workloads are gone.
		dep := &appsv1.Deployment{}
		Expect(errors.IsNotFound(k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, dep))).To(BeTrue())
		svc := &corev1.Service{}
		Expect(errors.IsNotFound(k8sClient.Get(ctx, types.NamespacedName{Name: pluginStoragotchi, Namespace: testNamespace}, svc))).To(BeTrue())
		cm := &corev1.ConfigMap{}
		Expect(errors.IsNotFound(k8sClient.Get(ctx, types.NamespacedName{Name: "storagotchi-config", Namespace: testNamespace}, cm))).To(BeTrue())

		// Reconciling a vanished CR is a no-op.
		reconcilePlugin(ctx, pluginR, plugin.Name)
	})
})
