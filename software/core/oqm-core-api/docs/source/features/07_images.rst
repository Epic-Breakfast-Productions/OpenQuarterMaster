Images
================

Images provide a wealth of extra usability and context for the system.

Images here are considered more "thumbnails" than anything; the intent is for them to be used in a faster, more at-a-glance usecase. You can still upload non-processed image files as a :doc:`08_files`.

These are database-specific.

Image Processing
----------------

In order to serve the thumbnail-style role of these images, some image processing is done when a new image is uploaded to the service.

These are only required for valid, rasterized image formats (these simply don't apply to SVG, for example).

Resizing
........

The image is optionally resized to a configured size. This is not a crop, but an actual resize.

The default is to resize to a ``750px`` square.

Encoding Normalization
......................

Uploaded images are automatically re-saved to a configured image format. Default is ``JPEG``.

Accepted Types
--------------

The following are the filetypes accepted:

* `PNG <https://en.wikipedia.org/wiki/PNG>`_
* `JPEG <https://en.wikipedia.org/wiki/JPEG>`_
* `BMP <https://en.wikipedia.org/wiki/BMP_file_format>`_
* `GIF <https://en.wikipedia.org/wiki/GIF>`_ (hard 'G')
* `WebP <https://en.wikipedia.org/wiki/WebP>`_
* `SVG <https://en.wikipedia.org/wiki/SVG>`_ (skips image processing)

Data
----

These are requirements for the image data to hold.

Revisions
.........

Images are handled by revisions, where you can upload additional versions of the same image.

File Data
.........

The actual file data.

Metadata
........

Metadata about the file. Name, description, source, etc.

Actions
-------

These are the actions you can perform on images.

Add
...

You can add new image. This adds the first revision.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Read Data
.........

The image data can be retrieved and used. Specific revisions or just 'latest'.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Metadata
.............

The metadata held about the image can be retrieved.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Search
......

You can search for images in a common way.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update File
...........

The image file can be updated, adding a revision.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Update Metadata
...............

Updating the metadata about an image.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Deleting an image.

Delete Reference Behavior
_________________________

Removal of any reference to the image being deleted is a prerequisite to deletion, not performed by deletion. Deletion will fail if references still exist.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``
