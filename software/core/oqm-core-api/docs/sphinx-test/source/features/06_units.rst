Units
================

There are many ways to count and measure physical stuffs.

The system strives to support as many useful units as possible.

All units, provided or custom, are system-wide, and are available to all databases.

Provided Units
--------------

The system starts off by providing a wide array of units for any possible inventory related usecase.

Custom Units
------------

Users should be able to create units for their own uses. Units are system-wide, meaning they do not only pertain to one :doc:`02_database`, but they are usable in all of them.

Custom units can either be complete separate units from the provided ones, or derived form the provided ones, or other custom units. For example, one can add a new unit for a pack of 5 things, derived from the provided ``Unit`` unit.

Add
___

An admin can add a new custom unit.

Required Roles
..............

This requires one of the following roles to do:

* ``inventoryAdmin``
