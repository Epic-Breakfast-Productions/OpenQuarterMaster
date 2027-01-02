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
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// QuarterMasterSpec defines the desired state of QuarterMaster.
//
// One QuarterMaster CR describes one OQM deployment in one namespace
// (namespace-scoped; many instances per cluster are supported).
type QuarterMasterSpec struct {
	// Version is the desired QuarterMaster stack version. Changes to this
	// field drive rolling upgrades of the core components.
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:Pattern=`^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.\-]+)?$`
	Version string `json:"version"`

	// ImageRegistry is the default registry for oqm-* images
	// (e.g. "docker.io/ebprod"). Images are resolved as
	// <imageRegistry>/<component>:<version>.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:Pattern=`^[a-zA-Z0-9.\-]+(:[0-9]+)?(/[a-zA-Z0-9._\-/]+)?$`
	ImageRegistry string `json:"imageRegistry,omitempty"`

	// ImagePullSecrets is the list of Secret names in this namespace used to
	// pull the oqm-* images.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxItems=20
	ImagePullSecrets []string `json:"imagePullSecrets,omitempty"`

	// Core is the baseline OQM component set: core-api, core-base_station,
	// core-characteristics, and the optional homepage splash/nav page.
	// +kubebuilder:validation:Optional
	Core CoreSpec `json:"core,omitempty"`

	// Dependencies are external infrastructure references (MongoDB, Keycloak,
	// Kafka). The operator references them but never owns data-plane objects.
	// Only namespaced (same-namespace) references are allowed.
	// +kubebuilder:validation:Optional
	Dependencies DependenciesSpec `json:"dependencies,omitempty"`

	// Ingress configures external access to the stack (Ingress path in
	// v1alpha1; Gateway API may be added later).
	// +kubebuilder:validation:Optional
	Ingress IngressSpec `json:"ingress,omitempty"`

	// Plugins is the declarative list of plugins attached to this instance.
	// The operator creates/adopts the corresponding OQMPlugin CRs so both
	// declarative and per-CR styles work.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxItems=50
	Plugins []PluginSpec `json:"plugins,omitempty"`
}

// CoreSpec defines the desired state of the baseline OQM components.
type CoreSpec struct {
	// API is the oqm-core-api component (Core API service).
	// +kubebuilder:validation:Optional
	API ComponentSpec `json:"api,omitempty"`

	// BaseStation is the oqm-core-base_station component.
	// +kubebuilder:validation:Optional
	BaseStation ComponentSpec `json:"baseStation,omitempty"`

	// Characteristics is the oqm-core-characteristics component
	// (system identification/navigation data service).
	// +kubebuilder:validation:Optional
	Characteristics ComponentSpec `json:"characteristics,omitempty"`

	// Homepage is the optional gethomepage.dev splash/nav page.
	// +kubebuilder:validation:Optional
	Homepage ComponentSpec `json:"homepage,omitempty"`
}

// ComponentSpec defines the desired state of a single OQM component.
type ComponentSpec struct {
	// Enabled toggles the component. Disabled components are not reconciled.
	// +kubebuilder:validation:Optional
	// +kubebuilder:default=true
	Enabled bool `json:"enabled,omitempty"`

	// Replicas is the desired number of pod replicas for the component.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:Minimum=0
	// +kubebuilder:validation:Maximum=100
	// +kubebuilder:default=1
	// +optional
	Replicas *int32 `json:"replicas,omitempty"`

	// Resources are the compute resource requirements for the component pods.
	// +kubebuilder:validation:Optional
	Resources corev1.ResourceRequirements `json:"resources,omitempty"`
}

// DependenciesSpec defines external infrastructure references for an instance.
// The operator never owns these objects; how the instance's infrastructure is
// provisioned (dedicated database, shared database, or a DB operator) is the
// cluster owner's choice.
type DependenciesSpec struct {
	// Mongo is the MongoDB connection reference.
	// +kubebuilder:validation:Optional
	Mongo MongoDependency `json:"mongo,omitempty"`

	// Keycloak is the Keycloak realm/client reference. Keycloak is the auth
	// backbone for every component.
	// +kubebuilder:validation:Optional
	Keycloak KeycloakDependency `json:"keycloak,omitempty"`

	// Kafka is the optional message bus reference; only plugins that need it
	// require Kafka. Core components run without it.
	// +kubebuilder:validation:Optional
	Kafka KafkaDependency `json:"kafka,omitempty"`
}

// MongoDependency references an external MongoDB instance.
type MongoDependency struct {
	// ConnectionSecretRef names a Secret in this namespace holding the
	// MongoDB connection information (URI/credentials).
	// +kubebuilder:validation:Required
	ConnectionSecretRef corev1.LocalObjectReference `json:"connectionSecretRef"`
}

// KeycloakDependency references an external Keycloak instance.
type KeycloakDependency struct {
	// BaseURL is the Keycloak base URL (e.g. "https://keycloak.example.com").
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:Pattern=`^https?://[a-zA-Z0-9.\-]+(:[0-9]+)?(/[a-zA-Z0-9._\-/]*)?$`
	BaseURL string `json:"baseUrl"`

	// ClientID is the OIDC client id registered for this instance.
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:MinLength=1
	// +kubebuilder:validation:MaxLength=255
	ClientID string `json:"clientId"`

	// RealmSecretRef names a Secret in this namespace holding the realm
	// configuration/credentials for the OQM realm.
	// +kubebuilder:validation:Required
	RealmSecretRef corev1.LocalObjectReference `json:"realmSecretRef"`
}

// KafkaDependency references an external Kafka instance (optional).
type KafkaDependency struct {
	// Enabled toggles use of the message bus. Defaults to false; only plugins
	// that need Kafka require it.
	// +kubebuilder:validation:Optional
	// +kubebuilder:default=false
	Enabled bool `json:"enabled,omitempty"`

	// BootstrapSecretRef names a Secret in this namespace holding the Kafka
	// bootstrap/connection information. Required when enabled is true.
	// +kubebuilder:validation:Optional
	// +optional
	BootstrapSecretRef corev1.LocalObjectReference `json:"bootstrapSecretRef,omitempty"`
}

// IngressSpec defines external access to the stack.
// +kubebuilder:validation:XValidation:rule="!self.enabled || (has(self.className) && size(self.className) > 0 && has(self.host) && size(self.host) > 0)",message="ingress.className and ingress.host are required when ingress is enabled"
type IngressSpec struct {
	// Enabled toggles creation of the Ingress resource.
	// +kubebuilder:validation:Optional
	// +kubebuilder:default=false
	Enabled bool `json:"enabled,omitempty"`

	// ClassName is the Ingress class name (e.g. "traefik"). Required when
	// enabled is true.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=253
	ClassName string `json:"className,omitempty"`

	// Host is the primary hostname for the stack (e.g. "oqm.example.com").
	// Required when enabled is true.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=253
	Host string `json:"host,omitempty"`

	// TLSSecretRef names a Secret in this namespace holding the TLS
	// certificate/key for the host. Optional; TLS is configured when set.
	// +kubebuilder:validation:Optional
	TLSSecretRef corev1.LocalObjectReference `json:"tlsSecretRef,omitempty"`
}

// PluginSpec is a declarative plugin attachment on a QuarterMaster instance.
// Full plugin lifecycle (version, config) lives on the corresponding OQMPlugin
// CR; entries here name which plugins belong to the instance.
type PluginSpec struct {
	// Name is the plugin catalog id (DNS-1123 subdomain, e.g. "storagotchi").
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:Pattern=`^[a-z0-9]([-a-z0-9]*[a-z0-9])?$`
	// +kubebuilder:validation:MaxLength=63
	Name string `json:"name"`

	// Enabled toggles the plugin.
	// +kubebuilder:validation:Required
	Enabled bool `json:"enabled"`
}

// ComponentStatus reports the observed state of a single OQM component.
type ComponentStatus struct {
	// Name is the component identifier.
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:Enum=core-api;core-base_station;core-characteristics;homepage
	Name string `json:"name"`

	// Ready is the ready replica count as "ready/total" (e.g. "1/1").
	// +kubebuilder:validation:Required
	// +kubebuilder:validation:MaxLength=15
	Ready string `json:"ready"`

	// Image is the fully-qualified image currently running for the component.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=512
	Image string `json:"image,omitempty"`
}

// QuarterMasterStatus defines the observed state of QuarterMaster.
type QuarterMasterStatus struct {
	// Conditions is the set of condition types observed for the instance.
	// Standard types: "Available", "Progressing", "Degraded", "Upgrading".
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxItems=8
	Conditions []metav1.Condition `json:"conditions,omitempty"`

	// ObservedVersion is the stack version currently reconciled. It lags
	// spec.version during an upgrade and matches it when healthy.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxLength=64
	ObservedVersion string `json:"observedVersion,omitempty"`

	// Components reports per-component readiness and image.
	// +kubebuilder:validation:Optional
	// +kubebuilder:validation:MaxItems=16
	Components []ComponentStatus `json:"components,omitempty"`
}

// +kubebuilder:object:root=true
// +kubebuilder:subresource:status
// +kubebuilder:printcolumn:name="Version",type=string,JSONPath=`.spec.version`
// +kubebuilder:printcolumn:name="Observed",type=string,JSONPath=`.status.observedVersion`
// +kubebuilder:printcolumn:name="Available",type=string,JSONPath=`.status.conditions[?(@.type=="Available")].status`
// +kubebuilder:printcolumn:name="Age",type=date,JSONPath=`.metadata.creationTimestamp`

// QuarterMaster is the Schema for the quartermasters API.
type QuarterMaster struct {
	metav1.TypeMeta   `json:",inline"`
	metav1.ObjectMeta `json:"metadata,omitempty"`

	Spec   QuarterMasterSpec   `json:"spec,omitempty"`
	Status QuarterMasterStatus `json:"status,omitempty"`
}

// +kubebuilder:object:root=true

// QuarterMasterList contains a list of QuarterMaster.
type QuarterMasterList struct {
	metav1.TypeMeta `json:",inline"`
	metav1.ListMeta `json:"metadata,omitempty"`
	Items           []QuarterMaster `json:"items"`
}

func init() {
	SchemeBuilder.Register(&QuarterMaster{}, &QuarterMasterList{})
}
