Service Configuration
######################

This section goes over the available configuration for the service.

Service Specific Configuration
===============================

.. list-table::
   :header-rows: 1

   * - Config Key
     - Description
     - Values (Examples)
     - Default
   * - .. code-block:: none

          image-search.attributeFlag.attribute
     - The key of the attribute to look for in image metadata whether or not to include it in image searches
     -
     - .. code-block:: none

          oqm-plugin-image_search-process_image
   * - .. code-block:: none

          image-search.attributeFlag.defaultValue
     - The default value to use when the attribute to specify if to use an image for image searches
     - .. code-block:: none

          true

       .. code-block:: none

          false
     - .. code-block:: none

          true
   * - .. code-block:: none

          models.location.rootDir
     - Sets the root dir of where the various model files are saved. You should not need to change this.
     - .. code-block:: none

          /deployments/lib/models
     - .. code-block:: none

          /deployments/lib/models


MongoDB Configuration
=====================

For Mongo configuration, we leverage the settings as presented by Quarkus. For convenience, we have the most important configuration below, but
further options can be found on the `Quarkus MongoDB Configuration <https://quarkus.io/guides/mongodb#configuration-reference>`_ documentation.

.. list-table::
   :header-rows: 1

   * - Config Key
     - Description
     - Values (Examples)
     - Default
   * - .. code-block:: none

          QUARKUS_MONGODB_CONNECTION-STRING

       *Required*
     - The connection string to actually connect to Mongo
     - .. code-block:: none

           mongodb://${user}:${pass}@${host}:${port}
     - None, must supply this value.
   * - .. code-block:: none

          QUARKUS_MONGODB_DATABASE
     - The database to use for OQM. Also the prefix to use for specific datasets.
     - .. code-block:: none

           oqm-plugin-image_search
     - .. code-block:: none

          oqm-plugin-image_search

Kafka Configuration
=====================

For Kafka configuration, we leverage the settings as presented by Quarkus. For convenience, we have the most important configuration below, but
further options can be found on the `Quarkus Kafka Configuration <https://quarkus.io/guides/kafka#kafka-configuration>`_ documentation.

.. list-table::
   :header-rows: 1

   * - Config Key
     - Description
     - Values (Examples)
     - Default
   * - .. code-block:: none

          mp.messaging.incoming.oqm-events.bootstrap.servers

     - The kafka bootstrap server(s) to connect to.
     - .. code-block:: none

           OUTSIDE://{infra.kafka.host}:{infra.kafka.port}

     - None, must supply this value.

JWT Configuration
=====================

For JWT configuration, we leverage the settings as presented by Quarkus. For convenience, we have the most important configuration below, but
further options can be found on the `Quarkus JWT Configuration <https://quarkus.io/guides/security-jwt#configuration-reference>`_ documentation.


.. list-table::
   :header-rows: 1

   * - Config Key
     - Description
     - Values (Examples)
     - Default
   * - .. code-block:: none

          smallrye.jwt.verify.key.location

       *Required*

       Or, some configuration that provides the certs for JWT verification.
     - The location of where to retrieve certs to verify JWT's. Config property allows for a specified external or internal
       location of the public key. The value can be a relative path or a URL.
     - .. code-block:: none

          http://oqm-infra-keycloak:8080/realms/oqm/protocol/openid-connect/certs

       .. code-block:: none

          /path/to/cert.pub
     - None, must supply this value.

Metrics/OpenTelemetry Configuration
====================================

For OpenTelemetry configuration, we leverage the settings as presented by Quarkus. For convenience, we have the most important configuration below, but
further options can be found on the `Quarkus OpenTelemetry Configuration <https://quarkus.io/guides/opentelemetry#configuration-reference>`_ documentation.

.. list-table::
   :header-rows: 1

   * - Config Key
     - Description
     - Values (Examples)
     - Default
   * - .. code-block:: none

          quarkus.otel.exporter.otlp.endpoint

     - Where to export OpenTelemetry metrics to.
     - .. code-block:: none

          http://#{host}:4317
     - None.
