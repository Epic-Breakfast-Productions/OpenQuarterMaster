# OQM Helm Charts

This is where the source for the official OQM helm charts live.

## Charts

| Chart | Description | Status |
|---|---|---|
| [oqm-operator](oqm-operator/) | Installs the OQM Kubernetes operator and the QuarterMaster CRD; the operator manages OQM instances (one `QuarterMaster` CR per namespace) | Current |
| [oqm-core](oqm-core/) | Stands up core components + infrastructure directly | Deprecated — deploys `oqm-core-depot`, a dead project |

## Resources

 - https://devopscube.com/create-helm-chart/
 - https://helm.sh/docs/intro/using_helm/
