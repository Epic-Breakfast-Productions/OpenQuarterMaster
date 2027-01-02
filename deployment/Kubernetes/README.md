# Open QuarterMaster On Kubernetes

This directory houses resources and guides for getting Open QuarterMaster
running on Kubernetes.

## Layout

| Path | What it is |
|---|---|
| [`operator-go/`](operator-go/) | The OQM Kubernetes operator (Go, kubebuilder). Owns the runtime lifecycle of OQM deployments — the Kubernetes analogue of Station Captain. See its [README](operator-go/README.md) and [CRD design](operator-go/docs/crd-design.md). |
| [`helm/oqm-operator/`](helm/oqm-operator/) | Helm chart that installs the operator + `QuarterMaster` CRD. |
| [`helm/`](helm/) | Source for the official OQM Helm charts (see [helm/README.md](helm/README.md)). |
| [`docs/development.md`](docs/development.md) | Local development guide (minikube setup, etc.). |
| [`yaml/`](yaml/) | OpenShift / service-mesh flavored YAML (legacy flavor; not the recommended path). |
| [`docs/argocd`](docs/argocd/) | ArgoCD application manifests. |

## Quick start

1. Install the operator with the [`oqm-operator` chart](helm/oqm-operator/):

   ```sh
   helm install oqm-operator helm/oqm-operator --namespace oqm-system --create-namespace
   ```

2. Create a `QuarterMaster` CR in its own namespace — one CR = one OQM
   deployment. Full example and field reference:
   [`operator-go/README.md`](operator-go/README.md#create-a-quartermaster-instance).

3. Upgrade by bumping `spec.version` on the CR; tear down by deleting it.

## Conventions

- **One namespace per instance.** Many `QuarterMaster` CRs can run on one
  cluster; namespace isolation gives clean teardown and per-instance RBAC.
- **Stateful infra is referenced, never owned.** MongoDB, Keycloak, and
  Kafka are external; the CR carries Secret references only.
- **Homelab configs never land in this tree.** Maintainer-specific test
  deployments live in `operator-go/homelab/`, which is git-excluded and never
  committed. Do not add homelab references (cluster names, registries,
  namespaces) to committed files.