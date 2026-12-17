# oqm-operator chart

Installs the Open QuarterMaster Kubernetes operator (`deployment/Kubernetes/operator-go`)
and its custom resource definitions. The operator manages `QuarterMaster`
instances — one per namespace — each representing a full OQM deployment.

Plugin management CRDs are intentionally not included yet (later phase).

## Install

```sh
helm install oqm-operator ./oqm-operator \
  --namespace oqm-system --create-namespace
```

The chart does not create the namespace; pass `--create-namespace` or create it first.

## Values

| Key | Default | Description |
|---|---|---|
| `image.repository` | `docker.io/ebprod/oqm-k8s-operator` | Operator image |
| `image.tag` | chart `appVersion` | Image tag |
| `imagePullSecrets` | `[]` | Pull secrets |
| `replicaCount` | `1` | Manager replicas (leader election keeps one active) |
| `leaderElect` | `true` | Pass `--leader-elect` |
| `serviceAccount.create` | `true` | Create the operator ServiceAccount |
| `rbac.create` | `true` | Create ClusterRoles/RoleBindings |
| `metrics.service.enabled` | `true` | Metrics Service |
| `crds.keep` | `true` | Keep CRDs on uninstall (still upgraded on upgrade) |
| `extraArgs` | `[]` | Extra manager args (e.g. `--zap-log-level=debug`) |
| `resources` | 10m/64Mi req, 500m/128Mi lim | Manager resources |

## Notes

- CRDs live in `templates/crds/` (not Helm's `crds/` dir) so they upgrade with
  the chart; the `helm.sh/resource-policy: keep` annotation protects them and
  any existing custom resources from `helm uninstall`.
- Instances are namespace-scoped: many `QuarterMaster` CRs can run on one
  cluster, each in its own namespace.
- Stateful infrastructure (MongoDB, Keycloak, Kafka) is referenced by instance
  CRs, never provisioned by this chart.
