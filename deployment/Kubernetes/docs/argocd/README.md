# OQM Kubernetes with ArgoCD

> **Removed:** the `standard/` manifests (`core-depot-deployment.yaml`,
> `core-depot-service.yaml`) were deleted — they deployed `oqm-core-depot`, a
> dead project excluded from the operator baseline (see
> `../../operator-go/docs/crd-design.md` §1/§8). Kubernetes deployment is via the
> Helm charts in `../helm/` (start with `oqm-operator`), which installs the
> operator that manages OQM instances.

