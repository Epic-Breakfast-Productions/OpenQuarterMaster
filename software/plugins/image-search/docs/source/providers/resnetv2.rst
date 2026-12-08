Resnet V2
==================================

This section documents the Resnet V2 model and how it is used in this service.

Overview
--------

Resnet V2 is a model released in 2020 by Google. It provides both classification and feature-vector variants. For this service, we leverage the feature vector to compute similarity of images.

The model is used to compute what is called a "feature vector" for each image involved with searching. This vector is a distillation of the image into a preprocessed form that allows for easy comparison. The vector is a simple array of `float` numbers. This feature vector generation is the part that takes the longest, while comparing these vectors is comparatively trivial.

https://www.kaggle.com/models/google/resnet-v2/tensorFlow2/152-feature-vector

Process
--------

The process of leveraging this model is as follows:


Image Feature  Vector Creation
..............................

First, to create an image vector in any situation, we use the following process:

#. Load model (only done once at service startup)
#. Load image into byte array
#. Create Tensor from image data

   #. Convert image data array to Mat
   #. Resize image Mat to standard size (currently ``224``x``224``, optimized for model)
   #. Massage the data into the appropriate form and scale, and shape for Resnet
   #. Create tensor from processed image data data

#. Run tensor through ResnetV2 model, get output Tensor
#. Extract image vector as float array

Pre-processing
..............

The first step is to pre-process the feature vectors for existent images, and save them off for later. We do this as the images themselves don't change, and computing them at search-time is prohibitively expensive.

These vectors are saved in to a database with references to the image in the main OQM database. The service also handles synchronizing these saved vectors;

 - synchronizing and generating vectors where needed at startup
 - listening to image add, update, delete events from OQM Core API to proactively stay up to date as the service runs
 - removing deleted images from the vector set

Searching
.........

Searching is a simple and relatively quick process. First, the image to search with has a feature vector generated. Then, we iterate over all of the stored vectors for images in the OQM database specified. For each, we do the quick comparison of those vectors to get the difference score, which we then use to determine if we need to add to search results or not.
