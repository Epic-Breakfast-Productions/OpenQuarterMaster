Service REST Interfaces
==================================

This section goes over the various Rest interfaces provided.


.. dropdown:: Image Search
	:icon: code

	``POST`` ``/api/v1/{oqmDbIdOrName}/imageSearch``

	This is the main endpoint for searching for items with an image.

	Requires ``inventoryView`` role on JWT to call.

	POST data is in the form of a ``multipart/form-data`` ``POST`` request with the following data. Fields without default values are required:

	.. list-table::
		:header-rows: 1

		* - Field
		  - Description
		  - Type
		  - Example
		  - Default
		* - .. code-block:: none

			file

		  - The actual image file data
		  - .. code-block:: none

			application/octet-stream

		    JPG, and images accepted.
		  -
		  -
		* - .. code-block:: none

			fileName

		  - The name of the submitted file.
		  - .. code-block:: none

			text/plain

		  - .. code-block:: none

			image.jpg

		  -
		* - .. code-block:: none

			maxItemResults

		  - The maximum number of items to return as having images that match.
		  - .. code-block:: none

			text/plain

		  - .. code-block:: none

			10

		  - .. code-block:: none

			10
		* - .. code-block:: none

			maxImagesPerItem

		  - The maximum number of images to return as associated with each item.
		  - .. code-block:: none

			text/plain

		  - .. code-block:: none

			5

		  - .. code-block:: none

			5
		* - .. code-block:: none

			matchScoreThreshold

		  - The threshold of how similar the provided image should be to result images, in percent. ``0`` - ``100``.
		  - .. code-block:: none

			text/plain

		  - .. code-block:: none

			90

		  - .. code-block:: none

			75


	Example CURL request:

	.. code-block:: bash

		curl -X POST https://host.com/api/v1/default/imageSearch \
			-H "Authorization: Bearer YOUR_TOKEN" \
			-F file=@image.jpg \
			-F fileName=image.jpg

	Example return data:

	.. code-block:: json

		{
			"results": [ // ordered list of items, highest image score first.
				{
					"itemId": "6b11d43c08f8865af8421db9",
					"images": [ //images found associated with the item. Highest score first
						{
							"model": "RESNET_v2",
							"imageId": "6b11d43c08f8865af8421db5",
							"imageRevision": 1,
							"score": 0.9828585251277502
						}
					],
					// stats for this item
					"avgScore": 0.9828585251277502,
					"maxScore": 0.9828585251277502,
					"minScore": 0.9828585251277502,
					"numResults": 1
				}
			],
			//repeated search parameters for information
			"scoreThreshold": 0.75,
			"numItemResultsMax": 10,
			"numImagesPerItemMax": 5,

			//stats about the results
			"numItemResultsTotal": 1,
			"numImageResultsTotal": 1,
			"numImageResults": 1,
			"numItems": 1,
			"avgScore": 0.9828585251277502,
			"maxScore": 0.9828585251277502,
			"minScore": 0.9828585251277502
		}

.. dropdown:: System Status
	:icon: code

	``GET`` ``/api/v1/status``

	This is how you can get information about what is going on in the service. Simple ``GET`` call, no parameters.

	Requires auth to be provided, no particular roles necessary.

	Example return data:

	.. code-block:: json

		{
			// If the system is currently processing image data for later searches
			"processing": false
		}

.. dropdown:: Synchronize
	:icon: code

	``GET``/``DELETE`` ``/api/v1/modelManage/``

	This is how you can manually trigger a synchronization process, where the system actively iterates over OQM databases, searching for images not yet preprocessed. Simple ``GET`` or ``DELETE`` call, no parameters.

	A ``GET`` call will just synchronize. A ``DELETE`` call will remove all existent preprocessed image data before re-synchronizing.

	Requires ``inventoryAdmin`` role on JWT to call.

	Returns no data, and success code is ``202`` (accepted), as the synchronize process has started, but not yet completed upon return.
