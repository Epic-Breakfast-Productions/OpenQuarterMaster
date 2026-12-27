General Object Requirements
===========================

These requirements go over general requirements for all held data objects.

.. admonition:: Definitions

	.. glossary::
		Relation
			A `Relationship <https://www.geeksforgeeks.org/dbms/what-is-relationship-in-dbms/>`_ is when one object in the database references another database object. This allows for a more modular and flexible design.

Relations
--------------

Objects in this database have relations, linking some objects to others.

Reference Removal before deletion
+++++++++++++++++++++++++++++++++

In order to keep the database consistent, we must enforce not having dangling references to since deleted objects.

Before deleting an object, the following conditions must be met:

- All references TO the object must be removed

OR

- All referencing objects must be deleted along with the object

This could be accomplished by making this deletion a prerequisite of the deletion, or an automatic process.

Data Changes
------------

History
+++++++

Generally speaking, all objects are to have an associated history for each individual. This history is intended as additive only, as in immutable as it is created.

Reference Preservation Exception
................................

Given history records are intended to be immutable once created, it is inevitable that object references from a given history record can break. The need to preserve accurate history outweighs the need for database integrity for these entries. To this end, history events are exempt from calculations determining if an object is referenced before an action breaking this relation is taken.

Messaging
+++++++++

All individual data changes are to be sent out in the form of a message sent via the :ref:`requirement-interfaces-messaging` interface.
This is not necessarily the whole change, just a notification of the change, along with relevant information.
