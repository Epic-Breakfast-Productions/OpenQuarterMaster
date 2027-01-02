# oqm-operator chart

Installs the Open QuarterMaster Kubernetes operator
([`deployment/Kubernetes/operator-go`](../operator-go/)) and its custom
resource definitions. The operator manages `QuarterMaster` instances — one
per namespace — each representing a full OQM deployment.

Plugin management CRDs are intentionally not included yet (later phase).

## Install

```sh
helm install oqm-operator ./oqm-operator \
  --namespace oqm-system --create-namespace
```

The chart does not create the namespace; pass `--create-namespace` or create
it first.

## Create your first instance

The chart installs the `quartermasters.quartermaster.oqm.ebp.tech` CRD. Create
a namespace per instance and apply a `QuarterMaster` CR (full field reference
in the [operator README](../operator-go/README.md#field-reference)):

```yaml
# my-oqm.yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: QuarterMaster
metadata:
  name: my-oqm
  namespace: oqm-a
spec:
  version: "1.1.4"
  imageRegistry: docker.io/ebprod
  core:
    api:             { enabled: true }
    baseStation:     { enabled: true }
    characteristics: { enabled: true }
  dependencies:
    mongo:    { connectionSecretRef: { name: oqm-mongo-creds } }
    keycloak: { baseUrl: "https://keycloak.example.com", clientId: oqm,
                realmSecretRef: { name: oqm-keycloak-realm } }
  ingress:
    enabled: false
```

```sh
kubectl create namespace oqm-a
kubectl apply -f my-oqm.yaml
kubectl -n oqm-a get quartermasters
```

The operator references — never provisions — MongoDB, Keycloak, and Kafka;
create the referenced Secrets in the instance namespace yourself.

## Values

| Key | Default | Description |
|---|---|---|
| `image.repository` | `docker.io/ebprod/oqm-k8s-operator` | Operator image |
| `image.tag` | chart `appVersion` | Image tag |
| `image.pullPolicy` | `IfNotPresent` | Image pull policy |
| `imagePullSecrets` | `[]` | Pull secrets |
| `nameOverride` / `fullnameOverride` | `""` | Resource naming overrides |
| `replicaCount` | `1` | Manager replicas (leader election keeps one active) |
| `leaderElect` | `true` | Pass `--leader-elect` |
| `serviceAccount.create` | `true` | Create the operator ServiceAccount |
| `serviceAccount.name` | `""` | Use an existing ServiceAccount (takes precedence) |
| `rbac.create` | `true` | Create ClusterRoles/RoleBindings |
| `metrics.service.enabled` | `true` | Metrics Service (port `8443`) |
| `crds.keep` | `true` | Keep CRDs on uninstall (still upgraded on upgrade) |
| `extraArgs` | `[]` | Extra manager args (e.g. `--zap-log-level=debug`) |
| `resources` | 10m/64Mi req, 500m/128Mi lim | Manager resources |
| `nodeSelector` / `tolerations` / `affinity` | `{}` / `[]` / `[]` | Scheduling constraints |

## Upgrade

```sh
helm upgrade oqm-operator ./oqm-operator -n oqm-system
```

CRDs live in `templates/crds/` (not Helm's `crds/` dir) so they upgrade with
the chart. OQM stack upgrades (component versions) happen through the
`QuarterMaster` CR's `spec.version` field, not through this chart — see the
[operator README](../operator-go/README.md#upgrade-flow).

## Uninstall

```sh
# Delete instance CRs first — crds.keep=true protects the CRD from deletion,
# but the operator itself goes away and can no longer reconcile instances.
kubectl delete -f my-oqm.yaml
helm uninstall oqm-operator -n oqm-system
# Optionally remove the CRD when no instances remain:
kubectl delete crd quartermasters.quartermaster.oqm.ebp.tech
```

## Notes

- The `helm.sh/resource-policy: keep` annotation on the CRD protects it and
  any existing custom resources from `helm uninstall`.
- Instances are namespace-scoped: many `QuarterMaster` CRs can run on one
  cluster, each in its own namespace.
- Stateful infrastructure (MongoDB, Keycloak, Kafka) is referenced by instance
  CRs, never provisioned by this chart.
- The reconcile loop that manages component workloads is still under
  development; CRs are accepted and validated today.

## Maintainer: syncing the CRD

After API changes in `operator-go`, regenerate and sync the chart copy:

```sh
cd ../operator-go
make generate manifests
python3 hack/sync_helm_crd.py       # copy generated CRD into templates/crds/
python3 hack/check_helm_sync.py     # verify chart renders identically
```