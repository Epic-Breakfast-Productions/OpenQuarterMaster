# OQM Helm Charts

This is where the source for the official OQM helm charts live.

## Charts

| Chart | Description | Status |
|---|---|---|
| [oqm-operator](oqm-operator/) | Installs the OQM Kubernetes operator and the QuarterMaster CRD; the operator manages OQM instances (one `QuarterMaster` CR per namespace) | Current |

> **Removed:** the former `oqm-core` chart was deleted — it deployed
> `oqm-core-depot`, a dead project excluded from the operator baseline
> (see `../operator-go/docs/crd-design.md` §1/§8). Install the operator and
> manage instances via the `oqm-operator` chart instead.

## Resources

 - https://devopscube.com/create-helm-chart/
 - https://helm.sh/docs/intro/using_helm/
