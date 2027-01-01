# oqm-k8s-operator

The Open QuarterMaster Kubernetes operator — the Kubernetes analogue of
**Station Captain**. It owns the *runtime lifecycle* of an OQM deployment
(install, upgrade, reconfigure, health), not one-time provisioning:

1. A single `QuarterMaster` CR describes one OQM deployment; the operator
   reconciles the whole stack (core-api, core-base_station,
   core-characteristics, optional homepage, plus the Ingress).
2. Version changes to the CR drive rolling upgrades of the core components.
3. Plugins get independent lifecycles and config, attached to an instance.
4. Stateful infrastructure (MongoDB, Keycloak, Kafka) is *referenced*, never
   owned — the operator never creates data-plane objects.

One namespace = one instance; many instances per cluster are supported.
The full design lives in [`docs/crd-design.md`](docs/crd-design.md) — read it
before changing the API.

**Status:** the `v1alpha1` API (CRD, schema, validation) is implemented and
the chart ships it. The reconcile loop that manages component workloads is
still under development; CRs are accepted and validated, but component
Deployment/Service/Ingress reconciliation lands incrementally.

## Contents

- [Install](#install)
- [Create a QuarterMaster instance](#create-a-quartermaster-instance)
- [Field reference](#field-reference)
- [Upgrade flow](#upgrade-flow)
- [Teardown](#teardown)
- [Development](#development)
- [`homelab/` convention](#homelab-convention)
- [License](#license)

## Install

### Prerequisites

- A Kubernetes v1.11.3+ cluster (v1.25+ recommended)
- `helm` 3.x (recommended path) **or** `kustomize` 5 + `make` (alternative path)
- `kubectl` configured against the target cluster
- Go 1.24+ / a container tool only if you build the operator image yourself

### Option A: Helm chart (recommended)

The [`oqm-operator` chart](../helm/oqm-operator/) installs the operator, its
RBAC, and the `QuarterMaster` CRD:

```sh
helm install oqm-operator ../helm/oqm-operator \
  --namespace oqm-system --create-namespace
```

The chart does not create the namespace; pass `--create-namespace` or create
it first. See the [chart README](../helm/oqm-operator/README.md) for all
values.

### Option B: kustomize (from source)

From this directory (`operator-go/`):

```sh
make docker-build docker-push IMG=<registry>/oqm-k8s-operator:<tag>  # if building your own image
make install   # install the CRD
make deploy IMG=<registry>/oqm-k8s-operator:<tag>   # deploy the manager
```

The committed manager manifest defaults to `controller:latest`; override the
image via the `IMG` variable or by patching `config/manager/manager.yaml`.

> **NOTE:** If you encounter RBAC errors, you may need cluster-admin
> privileges or to be logged in as an admin.

## Create a QuarterMaster instance

Create a namespace for the instance, then apply a CR. Full example (this also
lives at
[`config/samples/quartermaster_v1alpha1_quartermaster.yaml`](config/samples/quartermaster_v1alpha1_quartermaster.yaml)):

```yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: QuarterMaster
metadata:
  name: my-oqm
  namespace: oqm-a            # one namespace = one instance
spec:
  version: "1.1.4"            # desired stack version; drives upgrades
  imageRegistry: docker.io/ebprod   # images resolve as <registry>/<component>:<version>
  imagePullSecrets: []
  core:
    api:            { enabled: true, replicas: 1, resources: {} }
    baseStation:    { enabled: true, replicas: 1, resources: {} }
    characteristics: { enabled: true, replicas: 1 }
    homepage:       { enabled: false }   # optional splash/nav page
  dependencies:                       # external references; operator never owns these
    mongo:    { connectionSecretRef: { name: oqm-mongo-creds } }
    keycloak: { baseUrl: "https://keycloak.example.com", clientId: oqm,
                realmSecretRef: { name: oqm-keycloak-realm } }
    kafka:    { enabled: false, bootstrapSecretRef: { name: oqm-kafka-creds } }
  ingress:
    enabled: true
    className: traefik                # Ingress path in v1alpha1; Gateway API later
    host: oqm.example.com
    tlsSecretRef: { name: oqm-tls }
  plugins:
    - { name: storagotchi, enabled: true }
```

```sh
kubectl create namespace oqm-a
kubectl apply -f my-oqm.yaml
kubectl -n oqm-a get quartermasters   # Version / Observed / Available / Age columns
```

### Secrets you must provide

The operator only *references* Secrets — you create them in the instance
namespace:

| Secret | Referenced by | Contents |
|---|---|---|
| `oqm-mongo-creds` | `dependencies.mongo.connectionSecretRef` | MongoDB connection URI/credentials |
| `oqm-keycloak-realm` | `dependencies.keycloak.realmSecretRef` | OQM realm configuration/credentials |
| `oqm-kafka-creds` | `dependencies.kafka.bootstrapSecretRef` | Kafka bootstrap info (only when `kafka.enabled: true`) |
| `oqm-tls` | `ingress.tlsSecretRef` | TLS certificate/key for the host (optional) |
| (any names) | `imagePullSecrets` | Registry pull credentials (optional) |

Cross-namespace references are rejected — `SecretRef`s are namespaced
(`LocalObjectReference`) to keep instance isolation airtight.

## Field reference

### `spec`

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `version` | string | **yes** | — | Desired stack version; semver pattern `X.Y.Z[-prerelease]`. Changes drive rolling upgrades. |
| `imageRegistry` | string | no | — | Default registry for `oqm-*` images; resolved as `<imageRegistry>/<component>:<version>`. |
| `imagePullSecrets` | string[] | no | `[]` | Secret names in this namespace for pulling images (max 20). |
| `core.api` / `core.baseStation` / `core.characteristics` / `core.homepage` | `ComponentSpec` | no | enabled | Homogeneous component toggles. |
| `core.*.enabled` | bool | no | `true` | Disabled components are not reconciled. |
| `core.*.replicas` | int32 | no | `1` | 0–100. |
| `core.*.resources` | ResourceRequirements | no | `{}` | Standard k8s pod resources. |
| `dependencies.mongo.connectionSecretRef` | LocalObjectReference | **yes** (if mongo set) | — | MongoDB connection Secret. |
| `dependencies.keycloak.baseUrl` | string | **yes** (if keycloak set) | — | Keycloak base URL, e.g. `https://keycloak.example.com`. |
| `dependencies.keycloak.clientId` | string | **yes** (if keycloak set) | — | OIDC client id for this instance. |
| `dependencies.keycloak.realmSecretRef` | LocalObjectReference | **yes** (if keycloak set) | — | Realm Secret. |
| `dependencies.kafka.enabled` | bool | no | `false` | Only plugins that need the message bus require Kafka; core runs without it. |
| `dependencies.kafka.bootstrapSecretRef` | LocalObjectReference | required when `enabled: true` | — | Kafka bootstrap Secret. |
| `ingress.enabled` | bool | no | `false` | Creates the Ingress resource. |
| `ingress.className` | string | required when `ingress.enabled` | — | CEL-validated together with `host`. |
| `ingress.host` | string | required when `ingress.enabled` | — | Primary hostname for the stack. |
| `ingress.tlsSecretRef` | LocalObjectReference | no | — | TLS Secret; TLS configured when set. |
| `plugins[]` | PluginSpec[] | no | `[]` | Declarative plugin list (max 50). |
| `plugins[].name` | string | **yes** | — | Plugin catalog id, DNS-1123 pattern. |
| `plugins[].enabled` | bool | **yes** | — | Plugin toggle. |

### `status`

| Field | Notes |
|---|---|
| `conditions` | Standard types: `Available`, `Progressing`, `Degraded`, `Upgrading`. |
| `observedVersion` | Version currently reconciled; lags `spec.version` during an upgrade, matches when healthy. |
| `components[]` | Per-component `name` (enum: `core-api`, `core-base_station`, `core-characteristics`, `homepage`), `ready` (`"1/1"`), `image`. |

Owned-resource labels: `app.kubernetes.io/managed-by: oqm-operator`,
`app.kubernetes.io/part-of: <cr>`, `app.kubernetes.io/name: <component>`.

## Upgrade flow

1. Set `spec.version` to the target version.
2. The operator verifies target images exist, sets the `Upgrading` condition,
   and rolls core components one at a time (RollingUpdate strategy).
3. On success: `status.observedVersion` catches up and conditions go healthy.
   On failure: `Degraded` with a reason — **rollback is simply reverting
   `spec.version`**.
4. Plugins upgrade independently via their own `version` field.

```sh
kubectl -n oqm-a patch quartermaster my-oqm --type=merge -p '{"spec":{"version":"1.2.0"}}'
kubectl -n oqm-a get quartermaster my-oqm -w   # watch Observed/Available
```

## Teardown

```sh
# 1. Delete the instance CR (frees the namespace's OQM stack)
kubectl delete -f my-oqm.yaml

# 2a. Helm: remove the operator (CRDs are kept by default via
#     crds.keep=true so existing CRs are never orphaned; delete them first)
helm uninstall oqm-operator -n oqm-system
kubectl delete crd quartermasters.quartermaster.oqm.ebp.tech   # only when no instances remain

# 2b. kustomize path:
make undeploy     # remove the manager
make uninstall    # remove the CRDs
```

The operator never owns your MongoDB/Keycloak/Kafka data — tearing down an
instance leaves external infrastructure untouched.

## Development

```sh
make help            # list all targets
make test            # unit + envtest tests
make lint            # golangci-lint
make manifests generate   # regenerate CRDs + deepcopy after API changes
```

After changing the API (`api/v1alpha1/quartermaster_types.go`):

1. `make generate manifests`
2. Sync the chart copy of the CRD: `python3 hack/sync_helm_crd.py`
   (verify with `python3 hack/check_helm_sync.py`).
3. Update the sample CR and this README / [`docs/crd-design.md`](docs/crd-design.md)
   to match.

## Building and publishing the operator image

Local build/push with any container tool (defaults to docker):

```sh
make docker-build IMG=<registry>/<repo>:<tag>   # build only
make docker-push  IMG=<registry>/<repo>:<tag>   # push (needs a prior login)
make docker-buildx IMG=<registry>/<repo>:<tag>  # multi-arch build+push
```

The project convention is Docker Hub `ebprod/oqm-k8s-operator`. Pushing a
`v*` tag (e.g. `v0.1.0`) or running the workflow manually publishes
`<version>` + `latest` to that repo via
[`.github/workflows/publish-oqm-operator.yml`](../../../.github/workflows/publish-oqm-operator.yml)
in the repo root. It requires two repository secrets:
`DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (Docker Hub access token with
write access to the `ebprod` org). Until those exist, the workflow will
fail at login — build and push manually instead.

## `homelab/` convention

The [`homelab/`](homelab/) directory holds local test-deployment config for
the maintainer's homelab k3s cluster. It is **excluded from git and never
committed** — anything homelab-specific belongs there, not in the committed
tree. If you clone the repo you will not have it; do not add homelab
references (cluster names, registries, namespaces) to committed files.

## License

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