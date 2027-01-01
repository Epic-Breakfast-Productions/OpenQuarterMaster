Files
================

Files provide an easy way to attach extra data to your inventory.

Unlike :doc:`07_images`, files are stored and presented as they are uploaded, with no extra processing.

These are database-specific.

Data
----

These are requirements for the file data to hold.

Revisions
.........

Files are handled by revisions, where you can upload additional versions of the same file.

File Data
.........

The actual file data.

Metadata
........

Metadata about the file. Name, description, source, etc.

Actions
-------

These are the actions you can perform on files.

Add
...

You can add new file. This adds the first revision.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Read Data
.........

The file data can be retrieved and used. Specific revisions or just 'latest'.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Metadata
.............

The metadata held about the file can be retrieved.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Search
......

You can search for files in a common way.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update File
...........

The file data can be updated, adding a revision.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Update Metadata
...............

Updating the metadata about a file.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Deleting a file.

Delete Reference Behavior
_________________________

Removal of any reference to the file being deleted is a prerequisite to deletion, not performed by deletion. Deletion will fail if references still exist.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``
