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
	"reflect"
	"strings"

	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	networkingv1 "k8s.io/api/networking/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	apimeta "k8s.io/apimachinery/pkg/api/meta"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/apimachinery/pkg/util/intstr"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/controller"
	logf "sigs.k8s.io/controller-runtime/pkg/log"

	v1alpha1 "github.com/Epic-Breakfast-Productions/OpenQuarterMaster/deployment/Kubernetes/operator-go/api/v1alpha1"
)

const (
	// managedByLabel values the app.kubernetes.io/managed-by label on owned resources.
	managedByLabel = "oqm-operator"
	// defaultRegistry is used when spec.imageRegistry is empty.
	defaultRegistry = "docker.io/ebprod"

	// Standard label keys applied to owned resources (design §4.1).
	labelName      = "app.kubernetes.io/name"
	labelPartOf    = "app.kubernetes.io/part-of"
	labelManagedBy = "app.kubernetes.io/managed-by"
	labelVersion   = "app.kubernetes.io/version"

	// httpPortName is the conventional name of an HTTP workload port.
	httpPortName = "http"
)

// componentDef describes one core workload the operator owns. Names match the
// status.components[].name enum; images resolve as
// <spec.imageRegistry>/<image>:<spec.version> (crd-design.md §4.1).
type componentDef struct {
	name  string
	image string
	// port is the container port; components fronted by a Service expose it on 80.
	port int32
	spec func(v1alpha1.QuarterMasterSpec) v1alpha1.ComponentSpec
}

var coreComponents = []componentDef{
	{"core-api", "oqm-core-api", 8080, func(s v1alpha1.QuarterMasterSpec) v1alpha1.ComponentSpec { return s.Core.API }},
	{"core-base_station", "oqm-core-base_station", 8080, func(s v1alpha1.QuarterMasterSpec) v1alpha1.ComponentSpec { return s.Core.BaseStation }},
	{"core-characteristics", "oqm-core-characteristics", 8080, func(s v1alpha1.QuarterMasterSpec) v1alpha1.ComponentSpec { return s.Core.Characteristics }},
	{"homepage", "homepage", 80, func(s v1alpha1.QuarterMasterSpec) v1alpha1.ComponentSpec { return s.Core.Homepage }},
}

// QuarterMasterReconciler reconciles a QuarterMaster object. It owns the core
// component Deployments/Services, the optional Ingress, and status reporting
// (Available/Progressing/Degraded/Upgrading). Plugin lifecycle lives in
// reconcilePlugins below (OQMPlugin adoption, crd-design.md §4.2); mongo and
// Keycloak are external references the operator never owns, and their env
// wiring is a separate increment.
type QuarterMasterReconciler struct {
	client.Client
	Scheme *runtime.Scheme
}

//
// +kubebuilder:object:generate=false
// +kubebuilder:subresource:status
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=quartermasters,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=quartermasters/status,verbs=get;update;patch
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=quartermasters/finalizers,verbs=update
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=oqmplugins,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=oqmplugins/status,verbs=get;update;patch
// +kubebuilder:rbac:groups=apps,resources=deployments,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups="",resources=services,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups=networking.k8s.io,resources=ingresses,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups="",resources=events,verbs=create;patch

func (r *QuarterMasterReconciler) Reconcile(ctx context.Context, req ctrl.Request) (ctrl.Result, error) {
	log := logf.FromContext(ctx)

	qm := &v1alpha1.QuarterMaster{}
	if err := r.Get(ctx, req.NamespacedName, qm); err != nil {
		if apierrors.IsNotFound(err) {
			// QuarterMaster deleted; owned resources are garbage-collected via ownerRef.
			return ctrl.Result{}, nil
		}
		return ctrl.Result{}, err
	}
	log.V(1).Info("Reconciling QuarterMaster", "version", qm.Spec.Version)

	if err := r.reconcilePlugins(ctx, qm); err != nil {
		return ctrl.Result{}, err
	}

	statuses, allReady, err := r.reconcileComponents(ctx, qm)
	if err != nil {
		return ctrl.Result{}, err
	}
	if err := r.reconcileIngress(ctx, qm); err != nil {
		return ctrl.Result{}, err
	}
	if err := r.updateStatus(ctx, qm, statuses, allReady); err != nil {
		return ctrl.Result{}, err
	}
	return ctrl.Result{}, nil
}

// reconcileComponents creates/updates the Deployment+Service for every enabled
// core component and deletes the workloads of disabled ones. It returns the
// per-component status entries and whether all enabled components are ready
// (readyReplicas == desired replicas).
func (r *QuarterMasterReconciler) reconcileComponents(ctx context.Context, qm *v1alpha1.QuarterMaster) ([]v1alpha1.ComponentStatus, bool, error) {
	var (
		statuses []v1alpha1.ComponentStatus
		allReady = true
	)
	for _, c := range coreComponents {
		cs := c.spec(qm.Spec)
		depKey := types.NamespacedName{Name: resourceName(qm.Name, c.name), Namespace: qm.Namespace}
		dep := &appsv1.Deployment{}
		err := r.Get(ctx, depKey, dep)

		if !cs.Enabled {
			// Disabled: remove the owned workload so it does not linger.
			if err == nil {
				if derr := r.Delete(ctx, dep); derr != nil && !apierrors.IsNotFound(derr) {
					return nil, false, derr
				}
			} else if !apierrors.IsNotFound(err) {
				return nil, false, err
			}
			svc := &corev1.Service{ObjectMeta: metav1.ObjectMeta{Name: depKey.Name, Namespace: qm.Namespace}}
			if derr := r.Delete(ctx, svc); derr != nil && !apierrors.IsNotFound(derr) {
				return nil, false, derr
			}
			continue
		}

		image := componentImage(qm.Spec, c.image)
		desired := buildDeployment(qm, c, image)
		if err := ctrl.SetControllerReference(qm, desired, r.Scheme); err != nil {
			return nil, false, err
		}
		if apierrors.IsNotFound(err) {
			if err := r.Create(ctx, desired); err != nil {
				return nil, false, err
			}
		} else if err != nil {
			return nil, false, err
		} else {
			// Selector is immutable after creation; only reconcile mutable fields.
			dep.Spec.Replicas = desired.Spec.Replicas
			dep.Spec.Template = desired.Spec.Template
			if err := r.Update(ctx, dep); err != nil {
				return nil, false, err
			}
		}

		if err := r.reconcileService(ctx, qm, c); err != nil {
			return nil, false, err
		}

		// Re-read for the observed state to report. ReadyReplicas lags until
		// pods schedule; the deployment watch re-triggers this reconcile.
		if err := r.Get(ctx, depKey, dep); err != nil {
			return nil, false, err
		}
		replicas := int32(1)
		if cs.Replicas != nil {
			replicas = *cs.Replicas
		}
		if dep.Status.ReadyReplicas < replicas {
			allReady = false
		}
		statuses = append(statuses, v1alpha1.ComponentStatus{
			Name:  c.name,
			Ready: fmt.Sprintf("%d/%d", dep.Status.ReadyReplicas, replicas),
			Image: image,
		})
	}
	return statuses, allReady, nil
}

func (r *QuarterMasterReconciler) reconcileService(ctx context.Context, qm *v1alpha1.QuarterMaster, c componentDef) error {
	desired := &corev1.Service{
		ObjectMeta: metav1.ObjectMeta{
			Name:      resourceName(qm.Name, c.name),
			Namespace: qm.Namespace,
			Labels:    componentLabels(qm.Name, c.name),
		},
		Spec: corev1.ServiceSpec{
			Selector: componentSelector(qm.Name, c.name),
			Ports: []corev1.ServicePort{{
				Name:       httpPortName,
				Port:       80,
				TargetPort: intstr.FromInt32(c.port),
			}},
		},
	}
	if err := ctrl.SetControllerReference(qm, desired, r.Scheme); err != nil {
		return err
	}
	existing := &corev1.Service{}
	err := r.Get(ctx, client.ObjectKeyFromObject(desired), existing)
	if apierrors.IsNotFound(err) {
		return r.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	existing.Spec.Ports = desired.Spec.Ports
	existing.Spec.Selector = desired.Spec.Selector
	return r.Update(ctx, existing)
}

// reconcileIngress creates/updates the instance Ingress (fronting core-api)
// when enabled, and deletes it when disabled or host is unset.
func (r *QuarterMasterReconciler) reconcileIngress(ctx context.Context, qm *v1alpha1.QuarterMaster) error {
	key := types.NamespacedName{Name: qm.Name, Namespace: qm.Namespace}
	existing := &networkingv1.Ingress{}
	err := r.Get(ctx, key, existing)

	if !qm.Spec.Ingress.Enabled || qm.Spec.Ingress.Host == "" {
		if apierrors.IsNotFound(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return r.Delete(ctx, existing)
	}
	if err != nil && !apierrors.IsNotFound(err) {
		return err
	}

	pathType := networkingv1.PathTypePrefix
	desired := &networkingv1.Ingress{
		ObjectMeta: metav1.ObjectMeta{
			Name:      qm.Name,
			Namespace: qm.Namespace,
			Labels: map[string]string{
				labelPartOf:    qm.Name,
				labelManagedBy: managedByLabel,
			},
		},
		Spec: networkingv1.IngressSpec{
			IngressClassName: &qm.Spec.Ingress.ClassName,
			Rules: []networkingv1.IngressRule{{
				Host: qm.Spec.Ingress.Host,
				IngressRuleValue: networkingv1.IngressRuleValue{
					HTTP: &networkingv1.HTTPIngressRuleValue{
						Paths: []networkingv1.HTTPIngressPath{{
							Path:     "/",
							PathType: &pathType,
							Backend: networkingv1.IngressBackend{
								Service: &networkingv1.IngressServiceBackend{
									Name: resourceName(qm.Name, "core-api"),
									Port: networkingv1.ServiceBackendPort{Number: 80},
								},
							},
						}},
					},
				},
			}},
		},
	}
	if qm.Spec.Ingress.TLSSecretRef.Name != "" {
		desired.Spec.TLS = []networkingv1.IngressTLS{{
			Hosts:      []string{qm.Spec.Ingress.Host},
			SecretName: qm.Spec.Ingress.TLSSecretRef.Name,
		}}
	}
	if err := ctrl.SetControllerReference(qm, desired, r.Scheme); err != nil {
		return err
	}
	if apierrors.IsNotFound(err) {
		return r.Create(ctx, desired)
	}
	existing.Spec = desired.Spec
	return r.Update(ctx, existing)
}

// updateStatus writes conditions, observedVersion and componentStatus.
// Available/Progressing track whether every enabled component is ready;
// Degraded reports a previously-working instance whose components are not
// ready; Upgrading reports a version change that has not been observed yet.
// observedVersion advances to spec.version only when all components are ready.
func (r *QuarterMasterReconciler) updateStatus(ctx context.Context, qm *v1alpha1.QuarterMaster, statuses []v1alpha1.ComponentStatus, allReady bool) error {
	before := qm.Status.DeepCopy()
	observed := qm.Status.ObservedVersion
	upgrading := observed != "" && observed != qm.Spec.Version

	qm.Status.Components = statuses
	if allReady {
		qm.Status.ObservedVersion = qm.Spec.Version
	}

	available, progressing := metav1.ConditionFalse, metav1.ConditionTrue
	availableReason, progressingReason := "ComponentsNotReady", "Reconciling"
	if allReady {
		available, progressing = metav1.ConditionTrue, metav1.ConditionFalse
		availableReason, progressingReason = "AllComponentsReady", "Complete"
	}
	degraded := metav1.ConditionFalse
	degradedReason := "None"
	if !allReady && observed != "" {
		degraded, degradedReason = metav1.ConditionTrue, "ComponentsNotReady"
	}
	upgradingStatus, upgradingReason := metav1.ConditionFalse, "None"
	if upgrading {
		upgradingStatus, upgradingReason = metav1.ConditionTrue, "VersionChange"
	}

	setCondition := func(condType string, status metav1.ConditionStatus, reason, message string) {
		apimeta.SetStatusCondition(&qm.Status.Conditions, metav1.Condition{
			Type:               condType,
			Status:             status,
			Reason:             reason,
			Message:            message,
			ObservedGeneration: qm.Generation,
		})
	}
	setCondition("Available", available, availableReason, fmt.Sprintf("%d component(s) reported", len(statuses)))
	setCondition("Progressing", progressing, progressingReason, "core component workloads")
	setCondition("Degraded", degraded, degradedReason, "components not ready on a previously observed instance")
	setCondition("Upgrading", upgradingStatus, upgradingReason, fmt.Sprintf("observed %q, desired %q", observed, qm.Spec.Version))

	if reflect.DeepEqual(*before, qm.Status) {
		return nil
	}
	return r.Status().Update(ctx, qm)
}

// pluginSourceAnnotation marks how an OQMPlugin CR entered the operator's
// lifecycle: "declarative" (created from spec.plugins[]) or "imperative"
// (adopted from a hand-created CR, §4.2). Only declarative CRs are deleted
// when their spec.plugins[] entry goes away; imperative ones are user-managed.
const pluginSourceAnnotation = "quartermaster.oqm.ebp.tech/plugin-source"

// reconcilePlugins syncs OQMPlugin CRs so both declaration styles work
// (crd-design.md §4.2):
//   - enabled spec.plugins[] entries get CRs (created with an ownerRef),
//   - disabled entries get no CR,
//   - a CR attached to a different instance is never hijacked,
//   - hand-created CRs pointing at this instance are adopted (ownerRef),
//   - operator-created CRs removed from spec.plugins[] are deleted; adopted
//     and user-owned CRs are left alone.
//
// Version, image and config stay under the OQMPlugin CR's own control.
func (r *QuarterMasterReconciler) reconcilePlugins(ctx context.Context, qm *v1alpha1.QuarterMaster) error {
	desiredNames := map[string]bool{}
	for _, p := range qm.Spec.Plugins {
		if !p.Enabled {
			continue
		}
		desiredNames[p.Name] = true

		existing := &v1alpha1.OQMPlugin{}
		err := r.Get(ctx, types.NamespacedName{Name: p.Name, Namespace: qm.Namespace}, existing)
		if apierrors.IsNotFound(err) {
			desired := &v1alpha1.OQMPlugin{
				ObjectMeta: metav1.ObjectMeta{
					Name:      p.Name,
					Namespace: qm.Namespace,
					Labels: map[string]string{
						labelPartOf:    qm.Name,
						labelManagedBy: managedByLabel,
					},
					Annotations: map[string]string{pluginSourceAnnotation: "declarative"},
				},
			}
			if err := ctrl.SetControllerReference(qm, desired, r.Scheme); err != nil {
				return err
			}
			desired.Spec.InstanceRef = v1alpha1.PluginInstanceRef{Name: qm.Name}
			desired.Spec.Plugin = p.Name
			if err := r.Create(ctx, desired); err != nil && !apierrors.IsAlreadyExists(err) {
				return err
			}
			continue
		}
		if err != nil {
			return err
		}
		// Never hijack a CR attached to a different instance.
		if existing.Spec.InstanceRef.Name != "" && existing.Spec.InstanceRef.Name != qm.Name {
			continue
		}
		// Adopt a declared CR that has no owner yet.
		if !hasControllerOwner(existing, qm.UID) && len(existing.OwnerReferences) == 0 {
			if err := ctrl.SetControllerReference(qm, existing, r.Scheme); err != nil {
				return err
			}
			existing.Spec.InstanceRef = v1alpha1.PluginInstanceRef{Name: qm.Name}
			if existing.Annotations == nil {
				existing.Annotations = map[string]string{}
			}
			existing.Annotations[pluginSourceAnnotation] = "imperative"
			if err := r.Update(ctx, existing); err != nil {
				return err
			}
		}
	}

	list := &v1alpha1.OQMPluginList{}
	if err := r.List(ctx, list, client.InNamespace(qm.Namespace)); err != nil {
		return err
	}
	for i := range list.Items {
		cr := &list.Items[i]
		if hasControllerOwner(cr, qm.UID) {
			// Delete operator-created CRs no longer declared; imperative
			// (adopted) CRs are user-managed and survive.
			if cr.Annotations[pluginSourceAnnotation] == "declarative" && !desiredNames[cr.Spec.Plugin] {
				if err := r.Delete(ctx, cr); err != nil && !apierrors.IsNotFound(err) {
					return err
				}
			}
			continue
		}
		// Adoption pass: hand-created CRs pointing at this instance.
		if len(cr.OwnerReferences) > 0 || cr.Spec.InstanceRef.Name != qm.Name {
			continue
		}
		if err := ctrl.SetControllerReference(qm, cr, r.Scheme); err != nil {
			return err
		}
		if cr.Annotations == nil {
			cr.Annotations = map[string]string{}
		}
		cr.Annotations[pluginSourceAnnotation] = "imperative"
		if err := r.Update(ctx, cr); err != nil {
			return err
		}
	}
	return nil
}

// hasControllerOwner reports whether obj is controller-owned by the object
// with this UID.
func hasControllerOwner(obj metav1.Object, uid types.UID) bool {
	for _, ref := range obj.GetOwnerReferences() {
		if ref.UID == uid && ref.Controller != nil && *ref.Controller {
			return true
		}
	}
	return false
}

func buildDeployment(qm *v1alpha1.QuarterMaster, c componentDef, image string) *appsv1.Deployment {
	cs := c.spec(qm.Spec)
	replicas := int32(1)
	if cs.Replicas != nil {
		replicas = *cs.Replicas
	}
	labels := componentLabels(qm.Name, c.name)
	return &appsv1.Deployment{
		ObjectMeta: metav1.ObjectMeta{
			Name:      resourceName(qm.Name, c.name),
			Namespace: qm.Namespace,
			Labels:    labels,
		},
		Spec: appsv1.DeploymentSpec{
			Replicas: &replicas,
			Selector: &metav1.LabelSelector{MatchLabels: componentSelector(qm.Name, c.name)},
			Template: corev1.PodTemplateSpec{
				ObjectMeta: metav1.ObjectMeta{Labels: labels},
				Spec: corev1.PodSpec{
					ImagePullSecrets: imagePullSecrets(qm.Spec.ImagePullSecrets),
					Containers: []corev1.Container{{
						Name:      sanitizeName(c.name),
						Image:     image,
						Resources: cs.Resources,
						Ports:     []corev1.ContainerPort{{Name: httpPortName, ContainerPort: c.port}},
						Env:       componentEnv(c),
						EnvFrom:   kafkaEnvFrom(qm.Spec),
					}},
				},
			},
		},
	}
}

// componentEnv carries per-component container env. base_station reads its
// listen port from QUARKUS_HTTP_PORT (see deployment/Compose).
func componentEnv(c componentDef) []corev1.EnvVar {
	if c.name != "core-base_station" {
		return nil
	}
	return []corev1.EnvVar{{Name: "QUARKUS_HTTP_PORT", Value: fmt.Sprintf("%d", c.port)}}
}

// kafkaEnvFrom injects the Kafka bootstrap Secret as env when Kafka is enabled;
// components that do not need the message bus simply ignore the extra env.
func kafkaEnvFrom(spec v1alpha1.QuarterMasterSpec) []corev1.EnvFromSource {
	if !spec.Dependencies.Kafka.Enabled || spec.Dependencies.Kafka.BootstrapSecretRef.Name == "" {
		return nil
	}
	optional := true
	return []corev1.EnvFromSource{{
		SecretRef: &corev1.SecretEnvSource{
			LocalObjectReference: spec.Dependencies.Kafka.BootstrapSecretRef,
			Optional:             &optional,
		},
	}}
}

// imagePullSecrets converts the spec's string secret names to corev1 refs.
func imagePullSecrets(names []string) []corev1.LocalObjectReference {
	if len(names) == 0 {
		return nil
	}
	refs := make([]corev1.LocalObjectReference, 0, len(names))
	for _, n := range names {
		refs = append(refs, corev1.LocalObjectReference{Name: n})
	}
	return refs
}

func componentImage(spec v1alpha1.QuarterMasterSpec, image string) string {
	registry := spec.ImageRegistry
	if registry == "" {
		registry = defaultRegistry
	}
	return fmt.Sprintf("%s/%s:%s", registry, image, spec.Version)
}

func resourceName(qmName, component string) string {
	return sanitizeName(qmName + "-" + component)
}

// sanitizeName makes a component id safe for RFC 1123 resource names and
// container names (underscores are invalid; the status enum keeps them).
func sanitizeName(name string) string {
	return strings.ReplaceAll(name, "_", "-")
}

func componentLabels(qmName, component string) map[string]string {
	return map[string]string{
		labelName:      component,
		labelPartOf:    qmName,
		labelManagedBy: managedByLabel,
	}
}

func componentSelector(qmName, component string) map[string]string {
	return map[string]string{
		labelName:   component,
		labelPartOf: qmName,
	}
}

// SetupWithManager sets up the controller with the Manager.
func (r *QuarterMasterReconciler) SetupWithManager(mgr ctrl.Manager) error {
	return ctrl.NewControllerManagedBy(mgr).
		For(&v1alpha1.QuarterMaster{}).
		Owns(&appsv1.Deployment{}).
		Owns(&networkingv1.Ingress{}).
		WithOptions(controller.Options{MaxConcurrentReconciles: 2}).
		Named("quartermaster").
		Complete(r)
}
