.. OQM Core API documentation master file, created by
   sphinx-quickstart on Fri May 22 23:49:45 2026.
   You can adapt this file completely to your liking, but it should at least
   contain the root `toctree` directive.

#######################################
OQM Core API
#######################################

`Back to Overall Docs <https://docs.openquartermaster.com>`_

This project is the server providing the core functionality of Open QuarterMaster.

.. toctree::
   :maxdepth: 2
   :caption: Contents:

   running/index
   usage/index
   features/index
   design_decisions


Feature Overview
==================

This system is designed as a usecase-agnostic system to adapt to any inventory management usecase. It is specifically concerned with keeping track of what is where.

At a high level, these are the features provided by this service:

#. Storage location description and management
#. Item description and management, with flexible ways to describe items
#. Image and file attachments
#. Item categories
#. Keywords and attributes for custom data points
#. Identifier (sku, for example) generation
#. Barcode generation
#. Multi-user support
#. History
#. Transactions for item inventory changes
#. Flexible and customizable units
#. Multiple databases
#. Low Stock tracking
#. Expirations
#. Conditions

More specific, complete, and technical enumeration of features on the :doc:`features/index` page.

For expanding on this featureset, the larger OQM system leverages `Plugins <https://docs.openquartermaster.com/system.html#plugins>`_.

Indices and tables
==================

* :ref:`genindex`
* :ref:`search`

