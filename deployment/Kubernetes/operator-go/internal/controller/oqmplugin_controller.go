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
	"time"

	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/errors"
	apimeta "k8s.io/apimachinery/pkg/api/meta"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/apimachinery/pkg/util/intstr"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/controller/controllerutil"
	logf "sigs.k8s.io/controller-runtime/pkg/log"

	quartermasterv1alpha1 "github.com/Epic-Breakfast-Productions/OpenQuarterMaster/deployment/Kubernetes/operator-go/api/v1alpha1"
)

const (
	// pluginFinalizer guards workload cleanup on OQMPlugin deletion.
	pluginFinalizer = "quartermaster.oqm.ebp.tech/oqmplugin-cleanup"

	// pluginConfigMountPath is where the opaque plugin config ConfigMap is
	// mounted inside the plugin container.
	pluginConfigMountPath = "/etc/oqm-plugin"

	// pluginServicePort is the conventional port a plugin workload listens
	// on. v1alpha1 convention: plugins expose HTTP on 8080.
	pluginServicePort = 8080
)

// OQMPluginReconciler reconciles an OQMPlugin object: it attaches the plugin
// workload (Deployment/Service, plus a config ConfigMap) to the referenced
// QuarterMaster instance (design §4.2).
type OQMPluginReconciler struct {
	client.Client
	Scheme *runtime.Scheme
}

// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=oqmplugins,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=oqmplugins/status,verbs=get;update;patch
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=oqmplugins/finalizers,verbs=update
// +kubebuilder:rbac:groups=quartermaster.oqm.ebp.tech,resources=quartermasters,verbs=get;list;watch
// +kubebuilder:rbac:groups=apps,resources=deployments,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups="",resources=services,verbs=get;list;watch;create;update;patch;delete
// +kubebuilder:rbac:groups="",resources=configmaps,verbs=get;list;watch;create;update;patch;delete

// Reconcile moves the plugin workload toward the OQMPlugin spec: resolve the
// image, ensure the ConfigMap/Deployment/Service owned by this CR, and report
// attachment state on the status subresource.
func (r *OQMPluginReconciler) Reconcile(ctx context.Context, req ctrl.Request) (ctrl.Result, error) {
	log := logf.FromContext(ctx).WithValues("oqmplugin", req.NamespacedName)

	plugin := &quartermasterv1alpha1.OQMPlugin{}
	if err := r.Get(ctx, req.NamespacedName, plugin); err != nil {
		if errors.IsNotFound(err) {
			return ctrl.Result{}, nil
		}
		return ctrl.Result{}, err
	}

	// Deletion: remove owned workloads, then release the finalizer.
	if !plugin.DeletionTimestamp.IsZero() {
		if controllerutil.ContainsFinalizer(plugin, pluginFinalizer) {
			if err := r.deleteWorkloads(ctx, plugin); err != nil {
				return ctrl.Result{}, err
			}
			controllerutil.RemoveFinalizer(plugin, pluginFinalizer)
			if err := r.Update(ctx, plugin); err != nil {
				return ctrl.Result{}, err
			}
		}
		return ctrl.Result{}, nil
	}

	// Add the finalizer so deletion always cleans up workloads.
	if !controllerutil.ContainsFinalizer(plugin, pluginFinalizer) {
		controllerutil.AddFinalizer(plugin, pluginFinalizer)
		if err := r.Update(ctx, plugin); err != nil {
			return ctrl.Result{}, err
		}
	}

	// Resolve the referenced QuarterMaster instance (same namespace only).
	instance := &quartermasterv1alpha1.QuarterMaster{}
	instanceKey := types.NamespacedName{Name: plugin.Spec.InstanceRef.Name, Namespace: plugin.Namespace}
	if err := r.Get(ctx, instanceKey, instance); err != nil {
		if errors.IsNotFound(err) {
			log.Info("referenced QuarterMaster instance not found", "instance", instanceKey)
			r.markNotAttached(ctx, plugin, "InstanceNotFound",
				fmt.Sprintf("QuarterMaster %q not found in namespace %q", plugin.Spec.InstanceRef.Name, plugin.Namespace))
			return ctrl.Result{RequeueAfter: 30 * time.Second}, nil
		}
		return ctrl.Result{}, err
	}

	// Resolve the plugin image. Catalog does not exist yet (design §7):
	// explicit image wins, else <imageRegistry>/oqm-plugin-<id>:<version>.
	image, resolveReason := resolvePluginImage(plugin, instance)
	if image == "" {
		log.Info("cannot resolve plugin image yet", "reason", resolveReason)
		r.markNotAttached(ctx, plugin, resolveReason, imageResolutionMessage(plugin, instance))
		return ctrl.Result{RequeueAfter: 30 * time.Second}, nil
	}

	// Ensure ConfigMap (opaque config), Deployment, Service.
	if err := r.ensureConfigMap(ctx, plugin); err != nil {
		return ctrl.Result{}, err
	}
	if err := r.ensureDeployment(ctx, plugin, instance, image); err != nil {
		return ctrl.Result{}, err
	}
	if err := r.ensureService(ctx, plugin); err != nil {
		return ctrl.Result{}, err
	}

	// Report healthy attachment.
	changed := setPluginCondition(plugin, "Ready", metav1.ConditionTrue, "Attached",
		fmt.Sprintf("plugin workload attached to QuarterMaster %q", instance.Name))
	if !plugin.Status.Attached {
		plugin.Status.Attached = true
		changed = true
	}
	if plugin.Status.ObservedVersion != plugin.Spec.Version {
		plugin.Status.ObservedVersion = plugin.Spec.Version
		changed = true
	}
	if changed {
		if err := r.Status().Update(ctx, plugin); err != nil {
			return ctrl.Result{}, err
		}
	}
	return ctrl.Result{}, nil
}

// SetupWithManager sets up the controller with the Manager.
func (r *OQMPluginReconciler) SetupWithManager(mgr ctrl.Manager) error {
	return ctrl.NewControllerManagedBy(mgr).
		For(&quartermasterv1alpha1.OQMPlugin{}).
		Owns(&appsv1.Deployment{}).
		Owns(&corev1.Service{}).
		Owns(&corev1.ConfigMap{}).
		Named("oqmplugin").
		Complete(r)
}

// resolvePluginImage returns the fully-qualified plugin image and, when it
// cannot be resolved, the condition reason explaining why.
func resolvePluginImage(plugin *quartermasterv1alpha1.OQMPlugin, instance *quartermasterv1alpha1.QuarterMaster) (image string, reason string) {
	if plugin.Spec.Image != "" {
		return plugin.Spec.Image, ""
	}
	if plugin.Spec.Version == "" {
		return "", "ImageUnresolved"
	}
	if instance.Spec.ImageRegistry == "" {
		return "", "ImageUnresolved"
	}
	return fmt.Sprintf("%s/oqm-plugin-%s:%s", instance.Spec.ImageRegistry, plugin.Spec.Plugin, plugin.Spec.Version), ""
}

func imageResolutionMessage(plugin *quartermasterv1alpha1.OQMPlugin, instance *quartermasterv1alpha1.QuarterMaster) string {
	switch {
	case plugin.Spec.Version == "" && plugin.Spec.Image == "":
		return "spec.version (or spec.image) must be set: the plugin catalog does not exist yet (design §7)"
	case instance.Spec.ImageRegistry == "":
		return fmt.Sprintf("QuarterMaster %q has no spec.imageRegistry and the plugin has no spec.image override", instance.Name)
	default:
		return "cannot resolve plugin image"
	}
}

func (r *OQMPluginReconciler) markNotAttached(ctx context.Context, plugin *quartermasterv1alpha1.OQMPlugin, reason, message string) {
	changed := setPluginCondition(plugin, "Ready", metav1.ConditionFalse, reason, message)
	if plugin.Status.Attached {
		plugin.Status.Attached = false
		changed = true
	}
	if changed {
		_ = r.Status().Update(ctx, plugin)
	}
}

func (r *OQMPluginReconciler) deleteWorkloads(ctx context.Context, plugin *quartermasterv1alpha1.OQMPlugin) error {
	log := logf.FromContext(ctx)
	for _, obj := range []client.Object{
		&appsv1.Deployment{ObjectMeta: metav1.ObjectMeta{Name: plugin.Name, Namespace: plugin.Namespace}},
		&corev1.Service{ObjectMeta: metav1.ObjectMeta{Name: plugin.Name, Namespace: plugin.Namespace}},
		&corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{Name: configMapName(plugin), Namespace: plugin.Namespace}},
	} {
		if err := r.Delete(ctx, obj); err != nil && !errors.IsNotFound(err) {
			return err
		}
	}
	log.Info("removed plugin workloads")
	return nil
}

func (r *OQMPluginReconciler) ensureConfigMap(ctx context.Context, plugin *quartermasterv1alpha1.OQMPlugin) error {
	key := types.NamespacedName{Name: configMapName(plugin), Namespace: plugin.Namespace}
	existing := &corev1.ConfigMap{}
	err := r.Get(ctx, key, existing)
	if plugin.Spec.Config == nil {
		// No config: remove any stale ConfigMap.
		if err == nil {
			return r.Delete(ctx, existing)
		}
		if errors.IsNotFound(err) {
			return nil
		}
		return err
	}
	if err != nil && !errors.IsNotFound(err) {
		return err
	}
	desired := &corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{
		Name:      key.Name,
		Namespace: key.Namespace,
		Labels:    workloadLabels(plugin),
	}}
	if err := controllerutil.SetControllerReference(plugin, desired, r.Scheme); err != nil {
		return err
	}
	desired.Data = map[string]string{"config": string(plugin.Spec.Config.Raw)}
	if errors.IsNotFound(err) {
		return r.Create(ctx, desired)
	}
	existing.Data = desired.Data
	return r.Update(ctx, existing)
}

func (r *OQMPluginReconciler) ensureDeployment(ctx context.Context, plugin *quartermasterv1alpha1.OQMPlugin, instance *quartermasterv1alpha1.QuarterMaster, image string) error {
	key := types.NamespacedName{Name: plugin.Name, Namespace: plugin.Namespace}
	existing := &appsv1.Deployment{}
	err := r.Get(ctx, key, existing)

	replicas := int32(1)
	desired := &appsv1.Deployment{
		ObjectMeta: metav1.ObjectMeta{
			Name:      key.Name,
			Namespace: key.Namespace,
			Labels:    workloadLabels(plugin),
		},
		Spec: appsv1.DeploymentSpec{
			Replicas: &replicas,
			Selector: &metav1.LabelSelector{MatchLabels: workloadSelector(plugin, instance)},
			Template: corev1.PodTemplateSpec{
				ObjectMeta: metav1.ObjectMeta{Labels: podTemplateLabels(plugin, instance)},
				Spec: corev1.PodSpec{
					Containers: []corev1.Container{{
						Name:         plugin.Spec.Plugin,
						Image:        image,
						VolumeMounts: pluginVolumeMounts(plugin),
					}},
					Volumes: pluginVolumes(plugin),
				},
			},
		},
	}
	if err := controllerutil.SetControllerReference(plugin, desired, r.Scheme); err != nil {
		return err
	}

	if errors.IsNotFound(err) {
		return r.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	// Adopt/repair: bring the live Deployment back to the desired spec
	// (selector is immutable and must already match).
	existing.Spec.Replicas = desired.Spec.Replicas
	existing.Spec.Template = desired.Spec.Template
	return r.Update(ctx, existing)
}

func (r *OQMPluginReconciler) ensureService(ctx context.Context, plugin *quartermasterv1alpha1.OQMPlugin) error {
	key := types.NamespacedName{Name: plugin.Name, Namespace: plugin.Namespace}
	existing := &corev1.Service{}
	err := r.Get(ctx, key, existing)
	if errors.IsNotFound(err) {
		svc := &corev1.Service{
			ObjectMeta: metav1.ObjectMeta{
				Name:      key.Name,
				Namespace: key.Namespace,
				Labels:    workloadLabels(plugin),
			},
			Spec: corev1.ServiceSpec{
				Selector: pluginSelector(plugin),
				Ports: []corev1.ServicePort{{
					Name:       "http",
					Port:       pluginServicePort,
					TargetPort: intOrString(pluginServicePort),
				}},
			},
		}
		if err := controllerutil.SetControllerReference(plugin, svc, r.Scheme); err != nil {
			return err
		}
		return r.Create(ctx, svc)
	}
	if err != nil {
		return err
	}
	existing.Spec.Selector = pluginSelector(plugin)
	return r.Update(ctx, existing)
}

// Label helpers follow the design §4.1 conventions.
// workloadLabels labels the owned objects themselves (Deployment/Service/
// ConfigMap); podTemplateLabels adds the version on top for the pods.
func workloadLabels(plugin *quartermasterv1alpha1.OQMPlugin) map[string]string {
	return map[string]string{
		"app.kubernetes.io/managed-by": "oqm-operator",
		"app.kubernetes.io/name":       plugin.Spec.Plugin,
		"app.kubernetes.io/part-of":    plugin.Spec.InstanceRef.Name,
	}
}

func pluginSelector(plugin *quartermasterv1alpha1.OQMPlugin) map[string]string {
	return map[string]string{
		"app.kubernetes.io/managed-by": "oqm-operator",
		"app.kubernetes.io/name":       plugin.Spec.Plugin,
		"app.kubernetes.io/part-of":    plugin.Spec.InstanceRef.Name,
	}
}

func workloadSelector(plugin *quartermasterv1alpha1.OQMPlugin, _ *quartermasterv1alpha1.QuarterMaster) map[string]string {
	return pluginSelector(plugin)
}

func podTemplateLabels(plugin *quartermasterv1alpha1.OQMPlugin, instance *quartermasterv1alpha1.QuarterMaster) map[string]string {
	labels := pluginSelector(plugin)
	if plugin.Spec.Version != "" {
		labels["app.kubernetes.io/version"] = plugin.Spec.Version
	}
	_ = instance // instance kept for future instance-scoped labels
	return labels
}

func pluginVolumeMounts(plugin *quartermasterv1alpha1.OQMPlugin) []corev1.VolumeMount {
	if plugin.Spec.Config == nil {
		return nil
	}
	return []corev1.VolumeMount{{
		Name:      "plugin-config",
		MountPath: pluginConfigMountPath,
		ReadOnly:  true,
	}}
}

func pluginVolumes(plugin *quartermasterv1alpha1.OQMPlugin) []corev1.Volume {
	if plugin.Spec.Config == nil {
		return nil
	}
	return []corev1.Volume{{
		Name: "plugin-config",
		VolumeSource: corev1.VolumeSource{
			ConfigMap: &corev1.ConfigMapVolumeSource{
				LocalObjectReference: corev1.LocalObjectReference{Name: configMapName(plugin)},
			},
		},
	}}
}

func configMapName(plugin *quartermasterv1alpha1.OQMPlugin) string {
	return plugin.Name + "-config"
}

func intOrString(port int32) intstr.IntOrString {
	return intstr.FromInt32(port)
}

func setPluginCondition(plugin *quartermasterv1alpha1.OQMPlugin, condType string, status metav1.ConditionStatus, reason, message string) bool {
	return apimeta.SetStatusCondition(&plugin.Status.Conditions, metav1.Condition{
		Type:               condType,
		Status:             status,
		Reason:             reason,
		Message:            message,
		LastTransitionTime: metav1.Now(),
	})
}
