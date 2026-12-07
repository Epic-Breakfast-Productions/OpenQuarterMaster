Search Process
==================================

This section goes over how the service performs searches on images.

In General
----------

As stated, the Image Search Service leverages machine learning models to perform image-based searches, identifying which items are most closely resembling a provided image. The general workflow is described below:

.. mermaid::

	flowchart RL
		start((Search Call))
		callsStart@{ shape: diamond, label: "Search with Models" }
		provider1[ResnetV2 Model]
		providerOther@{ shape: procs, label: "..."}
		callsEnd@{ shape: diamond, label: "Collate results" }
		finish((Call Result))

		start --> callsStart
		callsStart --> provider1
		callsStart --> providerOther

		provider1 --> callsEnd
		providerOther --> callsEnd

		callsEnd --> finish


An example result from a search:

.. code-block:: json

	{
		"numItemResultsMax": 10,
		"numImagesPerItemMax": 5,
		"results": [
			{
				"itemId": "6b105f99f4a87392b7ab9fe0",
				"images": [
					{
						"model": "RESNET_v2",
						"imageId": "6b105f98f4a87392b7ab9fdc",
						"imageRevision": 1,
						"score": 0.9925501061917662
					}
				],
				"averageScore": 0.9925501061917662,
				"maxScore": 0.9925501061917662,
				"minScore": 0.9925501061917662,
				"numResults": 1
			}
		],
		"numItemResultsTotal": 11,
		"numImageResultsTotal": 11,
		"numImageResults": 11,
		"averageScore": 0.814473578021412,
		"maxScore": 0.9925501061917662,
		"minScore": 0.7608617584528641,
		"numItems": 10
	}

More information can be found on the :doc:`/interfaces` documentation page.


Search Providers
-----------------

A "search provider" is our term in this project to describe a given model used for matching images.

Each provider has its own methodology, workflow, and model for identifying images.

See :doc:`/providers/index` for details on the providers we have implemented with the system.
