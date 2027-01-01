Storage Blocks
================

Storage blocks are how the system describes where things are stored.

Data
----

Tree Structure
..............

Storage blocks are organized in a `Tree Structure <https://en.wikipedia.org/wiki/Tree_structure>`_, where a larger block can encompass smaller ones:

.. mermaid::

	flowchart TD

		addr[42 Wallaby Way]
		b1[Building 1]
		b2[Building 2]
		bn[...]

		b1r1[Room 1]
		b1r2[Room 2]
		b1rn[...]

		b2rn[...]

		b1r1s1[Shelf 1]
		b1r1s2[Shelf 2]
		b1r1sn[...]

		b1r2sn[...]

		addr --> b1
		addr --> b2
		addr --> bn

		b1 --> b1r1
		b1 --> b1r2
		b1 --> b1rn

		b2 --> b2rn

		b1r1 --> b1r1s1
		b1r1 --> b1r1s2
		b1r1 --> b1r1sn

		b1r2 --> b1r2sn

This structure is intended to make organization and visualization easier in the system.

Actions
-------

Add
...

Storage blocks can be added.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Search
......

Storage blocks can be searched for.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Data
.........

Storage block info can be retrieved.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update
......

Storage blocks can be updated.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Storage blocks can be deleted

Delete Reference Behavior
_________________________

Removal of any reference to the block being deleted is a prerequisite to deletion, not performed by deletion. Deletion will fail if references still exist.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``
