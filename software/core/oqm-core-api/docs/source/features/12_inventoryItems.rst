Inventory Items
================

Inventory items describe types of items being stored, but not directly representing the physical items.

Data
----

Name
....

Unit
....

The overall unit this item uses.

Derivative objects (stored items, low stock thresholds, etc) can use different units, but they must be directly compatible with this value.

Storage Type
............

The type of storage this item uses. More detail on each in the section below.

Not changeable after initial creation.

Description
...........

Storage Blocks
..............

Items can only be stored in specified associated storage blocks.

Block-specific Data
___________________

This is data that is directly associated with a specific block for this item.

Low Stock Threshold
+++++++++++++++++++

Identifiers
...........

Identifiers are additional bits of data that help identify the item. Examples being UPC codes, SKU's, etc.

Links
.....

These are standard URL-style links that link this item to other websites and resources.

Default Prices
..............

Given the item object is jut the type, we can just specify default prices here, which are automatically applied to stored items in calculations.

Default Stored Labels
.....................

Overall Low Stock Threshold
...........................

When the overall stock level (all stored items across all blocks) gets low enough to be considered "low stock").

Categories
..........

Images
......

Files
.....

Stats
.....

Statistics on the actual physical stored items. Calculated on transactions, provide a breakdown of relevant statistics at an overview and per-block level.

Keyword / Attributes
....................

Storage Types
-------------

There are a few different ways that physical stuffs can be stored. We define a few different types here to cover them.

Bulk
....

Amount List
...........

Unique Multi
............

Unique Single
.............

Mutex
-----

Given that actions performed on inventory items and derivative data can be multi-step, nontrivial calculations, it is needed to provide a mechanism for locking items to one mutative action being performed at one time.

This is provided by an item mutex, that is scalable and usable in a multi-tenant context.

The mutex is locked when a mutative action is initiated, and freed when the action concludes, successfully or otherwise. Other mutative actions attempted while this occurs need to wait until this first action resolves before they can go forward.

Actions
-------

Add
...

Items can be added.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Search
......

Items can be searched for.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Data
.........

Item data can be retrieved.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Update
......

Non-transactional updates (updates that do not change the amount or state of things stored) can be made.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``

Delete
......

Items can be deleted

Delete Reference Behavior
_________________________

When an item is deleted, the objects that reference it are also deleted. This is due to the fact that the other objects are derivative of the item object.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryEdit``
