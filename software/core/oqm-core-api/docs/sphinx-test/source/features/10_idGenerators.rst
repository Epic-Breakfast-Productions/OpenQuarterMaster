ID Generators
================

ID generators provide a mechanism to generate identifiers for the system.

An identifier could be anything; a SKU, or a serial number are common examples.

Data
----

Name
....

The name of the generator. For user reference.

ID Format
.........

The format of the id(s) to generate. Comprised of placeholders to provide unique and custom values.

For what contexts
.................

Specifiers to say what types of objects the ID generator is for.

Actions
-------

Add
...

Can add ID Generators

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Search
......

Can search for ID Generators

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Data
..........

Can get ID Generator data

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update
......

Can update ID generators.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Can delete ID Generators

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Generate IDs
............

Can generate identifiers from a generator.

Delete Reference Behavior
_________________________

Removal of any reference to the generator being deleted is a prerequisite to deletion, not performed by deletion. Deletion will fail if references still exist.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``
