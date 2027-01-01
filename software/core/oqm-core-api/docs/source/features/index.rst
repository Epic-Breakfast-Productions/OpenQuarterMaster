Features & Requirements
=======================

This is a comprehensive set of requirements to describe high level capabilities and features of the Core API service.

Intended as a traceable, authoritative itemization of requirements to trace functionalities, code, tests, and documentation back to.

Is NOT a low level implementation detailed document, rather a higher level set of generalized capabilities, requirements, and features.
This means that things like specific data models, implementation details, and similar low level information is not here.

.. toctree::
	:numbered:
	:maxdepth: 2
	:caption: Requirement Groups:

	01_nonfunctional
	02_database
	03_entitiesAuthRoles
	04_interfaces
	05_general_object
	06_units
	07_images
	08_files
	09_categories
	10_idGenerators
	11_storageBlocks
	12_inventoryItems
	13_storedItems
	14_transactions

Referencing these Requirements
------------------------------

When referencing these requirements in code/issues/etc, refer to them with ``OQMCA-<number>``, for easy identification.

For example, ``OQMCA-1.1``

Where to reference these requirements
.....................................

* The `OQM Feature ID` field on GitHub Issues
* In general production code, in a javadoc using ``@requirement OQMCA-``:

  .. code-block:: java

		/**
		 * Javadoc description....
		 * @requirement OQMCA-1.1
		 * @requirement OQMCA-1.2
		 */
* In Open API specification, using the extension:

  .. code-block:: java

		@GET
		@Operation(
			summary = "Searches the interacting entities.",
			// usage of @Extension in this context is preferable. Can also use @Extension elsewhere, but this is more precise to the whole of the API endpoint
			extensions = @Extension(name = "x-oqm-requirements", value = "[\"OQMCA-3.5.1\", \"OQMCA-3.5.2\"]", parseValue = true)
		)
		public Response get(){
* In test code, using ``@Tag("OQMCA-1")``:

  .. code-block:: java

		@Test
		@Tag("OQMCA-1.1")
		public void test(){

How to use these references
...........................

In general, the obvious usage is in the tying of requirements in this documentation to code and tests. However, there are more useful tie-ins:

* In tests: ``./gradlew clean test -Ptags=OQMCA-3``. Also tags are output at the beginning of test logs.
* In openapi schema / swagger
* In javadocs

An easily machine parsed itemization of these features can be found :download:`here </_static/OQMCA_features.json>`.
