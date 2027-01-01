Item Transactions
=================

Transactions are how we update the what is kept track of in inventory. Any updates pertaining to the change of inventory amount or where things are happen through transactions.

Process
-------

The generalized process for applying a transaction is as follows:

#. Submit Transaction to central endpoint
#. Acquire Item Mutex
#. Validate Transaction
#. Apply Transaction (do stored data changes)
#. Re-calculate derived data, stats for item
#. Save changes and return

Required Roles
--------------

Applying transactions requires one of the following roles to do:

* ``inventoryEdit``

Transaction Types
-----------------

These are all the transaction types we support

Basic
........

These are basic transactions, and apply to stored items in the "stored" state.

Add
___

Subtract
________

Transfer
________

Set
________

Checkout
........

These transactions are related to checking items in and out.

Checkout
________

Checkin
________
