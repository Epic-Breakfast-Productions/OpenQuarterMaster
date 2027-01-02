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

package v1alpha1

import (
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
)

// PluginInstanceRef references the QuarterMaster instance a plugin attaches
// to. The referenced object must be in the same namespace (cross-namespace
// references are rejected, matching the isolation rule in design §4.1).
type PluginInstanceRef struct {
	// Name is the name of the QuarterMaster CR in this namespace.
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:MinLength=1
	// +kubebuilder:validation:MaxLength=253
	Name string `json:"name"`
}

// OQMPluginSpec defines the desired state of OQMPlugin.
//
// The plugin catalog (design §7) does not exist yet, so the operator accepts
// an explicit version and/or image override and treats config as opaque.
// Image resolution order: spec.image (full override), else
// <instance.spec.imageRegistry>/oqm-plugin-<spec.plugin>:<spec.version>.
type OQMPluginSpec struct {
	// InstanceRef references the QuarterMaster instance this plugin attaches
	// to. The QuarterMaster must be in the same namespace.
	// +kubebuilder:validation:Required
	InstanceRef PluginInstanceRef `json:"instanceRef"`

	// Plugin is the plugin catalog id (DNS-1123 subdomain, e.g.
	// "storagotchi"). Until the catalog exists this is only used for image
	// naming (oqm-plugin-<id>) and resource naming.
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:Pattern=`^[a-z0-9]([-a-z0-9]*[a-z0-9])?$`
	// +kubebuilder:validation:MaxLength=63
	Plugin string `json:"plugin"`

	// Version is the desired plugin version. Plugins upgrade independently
	// of the QuarterMaster stack (design §6.4). Optional until the plugin
	// catalog can resolve it; an explicit image override also satisfies
	// workload resolution.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=64
	// +kubebuilder:validation:Pattern=`^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.\-]+)?$`
	Version string `json:"version,omitempty"`

	// Image is an optional full-image override (e.g. a third-party build).
	// When empty, the image is resolved from the instance registry and
	// spec.version.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=512
	Image string `json:"image,omitempty"`

	// Config is plugin-specific configuration, treated as opaque until the
	// catalog and validating webhook exist (design §7). It is stored on the
	// CR and mounted into the plugin pod as a ConfigMap.
	// +kubebuilder:validation:Optional
	Config *runtime.RawExtension `json:"config,omitempty"`
}

// OQMPluginStatus defines the observed state of OQMPlugin.
type OQMPluginStatus struct {
	// Conditions is the set of condition types observed for the plugin.
	// Standard types: "Ready", "Degraded".
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxItems=8
	Conditions []metav1.Condition `json:"conditions,omitempty"`

	// Attached reports whether the plugin workload is attached to the
	// referenced QuarterMaster instance (workload created and instance
	// resolved).
	// +kubebuilder:validation:Required
	Attached bool `json:"attached"`

	// ObservedVersion is the plugin version currently reconciled. It lags
	// spec.version during an upgrade and matches it when healthy.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=64
	ObservedVersion string `json:"observedVersion,omitempty"`
}

// +kubebuilder:object:root=true
// +kubebuilder:subresource:status
// +kubebuilder:printcolumn:name="Plugin",type=string,JSONPath=`.spec.plugin`
// +kubebuilder:printcolumn:name="Version",type=string,JSONPath=`.spec.version`
// +kubebuilder:printcolumn:name="Instance",type=string,JSONPath=`.spec.instanceRef.name`
// +kubebuilder:printcolumn:name="Attached",type=boolean,JSONPath=`.status.attached`
// +kubebuilder:printcolumn:name="Age",type=date,JSONPath=`.metadata.creationTimestamp`

// OQMPlugin is the Schema for the oqmplugins API: the lifecycle of a single
// plugin attached to a QuarterMaster instance (design §4.2).
type OQMPlugin struct {
	metav1.TypeMeta   `json:",inline"`
	metav1.ObjectMeta `json:"metadata,omitempty"`

	Spec   OQMPluginSpec   `json:"spec,omitempty"`
	Status OQMPluginStatus `json:"status,omitempty"`
}

// +kubebuilder:object:root=true

// OQMPluginList contains a list of OQMPlugin.
type OQMPluginList struct {
	metav1.TypeMeta `json:",inline"`
	metav1.ListMeta `json:"metadata,omitempty"`
	Items           []OQMPlugin `json:"items"`
}

func init() {
	SchemeBuilder.Register(&OQMPlugin{}, &OQMPluginList{})
}
