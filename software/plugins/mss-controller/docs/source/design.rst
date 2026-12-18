Service Design
==================================

This section goes over how the service is designed and operates internally:


.. mermaid::

	---
	title: Service Design
	---
	graph TD

		user((User))
		ModelFiles@{ shape: docs, label: "Model Files" }

		subgraph P-ImageSearch ["Image Search Plugin"]
			SearchService[Search Service]
			Providers@{ shape: procs }
			EH@{ shape: proc, label: "Event Handler" }
		end

		subgraph Infrastructure
			I-Mongo[(MongoDB)]
			I-Keycloak[Keycloak]
			I-Kafka[(Kafka)]
		end

		subgraph Core Components
			C-API[Core API]
		end

		SearchService -->|Searches With| Providers
		Providers -->|Read From| C-API
		Providers -->|Loads / Uses| ModelFiles
		EH -->|Passes Messages To| Providers
		Providers -->|Writes/Reads To| I-Mongo
		user -->|Searches Using| P-ImageSearch

		P-ImageSearch --> I-Mongo
		I-Kafka -->|Sends Messages To| EH
		P-ImageSearch -->|Auth using| I-Keycloak

		C-API --> I-Mongo
		C-API -->|Writes Messages to| I-Kafka
		C-API -->|Auth using| I-Keycloak

		subgraph Key
			key-ui[\UI/]
			key-service[Service]
			key-database[(Database)]
		end
