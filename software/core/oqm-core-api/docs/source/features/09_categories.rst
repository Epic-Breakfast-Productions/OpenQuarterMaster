Item Categories
================

Item categories are a way to categorize the different items in your inventory.

These are database-specific.

Data
----

Tree Structure
..............

Categories are organized in a `Tree Structure <https://en.wikipedia.org/wiki/Tree_structure>`_, where a larger block can encompass smaller ones:

.. mermaid::

	flowchart TD

		media[Media]
		tools[Tools]

		albums[Albums]
		movies[Movies]
		woodworking[Wood Working]
		mechanical[Mechanical]


		media --> albums
		media --> movies
		tools --> woodworking
		tools --> mechanical

This structure is intended to make organization and visualization easier in the system.

Coloring
........

Categories are to optionally be given a custom color to help differentiate between other categories.

Name
....

The name of the category

Description
...........

A quick description of the category

Images
......

Images that represent the category

Actions
-------

These are actions you can do with categories.

Add
...

Users can add categories.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Search
......

Users can search for categories.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Data
..........

Users can get category information.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update
......

Users can update categories.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Users can delete categories.

Delete Reference Behavior
_________________________

Removal of any reference to the category being deleted is a prerequisite to deletion, not performed by deletion. Deletion will fail if references still exist.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``



