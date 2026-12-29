Stored Items
================

Stored items are the actual representation of physical items.

On the naming, we came up with "stored item" before we moved to having the flexible system to describe "physical stuff we track but aren't strictly 'stored'". Renaming is tedious, so for now the name stays. If you think of a compelling name to call this that is distinct from the overall "Inventory Item", feel free to reach out.

Data
----

Item
.....

The item this stored is associated with.

Label
.....

Type
....

As with item storage types, there are different types of stored item to match with them. These are described here:

Amount
______

Adds an "amount" field. The default label for these is that amount value.

The unit used in the amount here needs to be compatible with the item.

Unique
______

Adds nothing, is just a unique thing. The default label for these is the ID of the stored item object from Mongodb.

State
.....

Stored
______

This specifies that the stored item is indeed stored in a specific storage block.

Expiration Date
...............

Condition
.........

Identifiers
...........

Prices
......

Files
.....

Images
......

Keyword / Attributes
....................

Actions
-------

Transact
........

More details in the :doc:`14_transactions` section.

Transactions are how stored items are added ore removed, and updated in certain ways. Any change to the state of stored items that affects statistics and totals need to occur through these transactions.

Search
......

Stored items can be searched for.

Required Roles
______________

This requires one of the following roles to do:

* ``inventoryView``

Read Data
.........

Stored item data can be retrieved.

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

* ``inventoryView``
