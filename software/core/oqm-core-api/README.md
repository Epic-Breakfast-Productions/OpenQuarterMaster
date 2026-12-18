# Open QuarterMaster Core API

![Core API](https://github.com/Epic-Breakfast-Productions/OpenQuarterMaster/actions/workflows/core-api.yml/badge.svg)
![Docker Image Version](https://img.shields.io/docker/v/ebprod/oqm-core-api?label=Docker%20Image)
<a href="https://docs.openquartermaster.com/components/software/core/api/" target="_blank">![Documentation](https://img.shields.io/badge/Documentation-green?logo=bookstack&logoColor=white)</a>

This project is the server providing the core functionality of Open QuarterMaster.

## TL;DR getting started:

Prerequisites:

 1. Java runtime and dev kit version 11 (official or open is fine)
 2. Docker (podman might also work, with some tweaks)

### Common Commands

#### Running in dev mode

Dev mode allows you to run this service in a way that facilitates development. Changes are automatically recompiled and served, along with dev resources like Mongo and Kafka being stood up for you.

```shell script
./gradlew quarkusDev
```

Dev ui at: http://localhost:8080/q/dev/

Swagger at: http://localhost:8080/openapi-ui/index.html

#### Tests

Regular set of tests:

```shell script
./gradlew test
```

