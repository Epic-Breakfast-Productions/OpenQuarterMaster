Item Categories
================

Item categories are a way to categorize the different items in your inventory.

Data
----

Tree Structure
..............

Categories are organized in a `Tree Structure <https://en.wikipedia.org/wiki/Tree_structure>`_, where a larger block can encompass smaller ones:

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

Coloring
........

Name
....

Description
...........

Image
.....

Actions
-------

Add
...

Search
......

Read Data
..........

Update
......

Delete
......



