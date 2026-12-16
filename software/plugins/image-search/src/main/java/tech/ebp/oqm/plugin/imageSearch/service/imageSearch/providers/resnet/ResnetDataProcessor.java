package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import io.opentelemetry.instrumentation.annotations.WithSpan;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import nu.pattern.OpenCV;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.opencv.core.*;
import org.opencv.imgcodecs.Imgcodecs;
import org.opencv.imgproc.Imgproc;
import org.tensorflow.Result;
import org.tensorflow.SavedModelBundle;
import org.tensorflow.Tensor;
import org.tensorflow.ndarray.FloatNdArray;
import org.tensorflow.ndarray.StdArrays;
import org.tensorflow.types.TFloat32;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ResnetFeatureVectorGenerationFailedException;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;

/**
 * Class to handle the usage and math of the resnet model.
 */
@Slf4j
@ApplicationScoped
public class ResnetDataProcessor {
	private static final String INPUT_TENSOR_NAME = "serving_default_inputs";
	private static final String OUTPUT_TENSOR_NAME = "StatefulPartitionedCall";
	/**
	 * This model recommends 224 x 224. Higher sizes, more accurate, longer process time.
	 * <p>
	 * Example; 500x500 seems to be 0.01 more accurate, but takes 2x as long
	 */
	private static final Size MODEL_IMAGE_SIZE = new Size(224, 224);
	private static final int FEATURE_VECTOR_SIZE = 2048;

	static {
		log.info("Loading OpenCV");
		OpenCV.loadLocally();
		log.info("OpenCV loaded");
	}

	@ConfigProperty(name = "models.location.resnetv2")
	URI modelLocation;

	@Getter(AccessLevel.PRIVATE)
	private SavedModelBundle model;

	/**
	 * Loads the resnet model to prepare for usage.
	 */
	@PostConstruct
	public void setUp() {
		log.info("Loading ResNet Model at location: {}", modelLocation);
		try {
			this.model = SavedModelBundle.load(modelLocation.toString());
		} catch (Exception e) {
			//TODO:: custom exception
			this.model = null;
			throw new IllegalStateException("FAILED to load model: " + e.getMessage(), e);
		}
		log.info("Loaded ResNet Model successfully.");
	}

	@PreDestroy
	public void cleanup() {
		if (this.modelLoaded()) {
			this.model.close();
			this.model = null;
		}
	}

	/**
	 * Hook for startup healthcheck.
	 *
	 * @return If the resnet model has been loaded.
	 */
	public boolean modelLoaded() {
		return this.getModel() != null;
	}

	/**
	 * Method for generating a feature vector from image data.
	 *
	 * @param imageBytes The bytes of image data
	 * @return The processed image feature vector
	 */
	@WithSpan
	public float[] generateImageFeatureVector(byte[] imageBytes) throws ResnetFeatureVectorGenerationFailedException {
		log.info("Generating image feature vector.");
		try (
			Tensor inputTensor = imageToTensor(imageBytes);
			Result outputTensor = model.session().runner().feed(INPUT_TENSOR_NAME, inputTensor).fetch(OUTPUT_TENSOR_NAME).run();
			Tensor output = outputTensor.get(0);
		) {
			return StdArrays.array2dCopyOf((FloatNdArray) output)[0];
		} catch (Exception e) {
			log.error("FAILED to build image feature vector: ", e);
			throw new ResnetFeatureVectorGenerationFailedException("FAILED to build image feature vector: " + e.getMessage(), e);
		}
	}

	/**
	 * Method for generating a feature vector from image data stream.
	 * <p>
	 * Wrapper for {@link #generateImageFeatureVector(byte[])}
	 *
	 * @param imageStream the inputstream of the image to generate the vector for.
	 * @return The processed image feature vector
	 */
	public float[] generateImageFeatureVector(InputStream imageStream) throws IOException {
		return this.generateImageFeatureVector(imageStream.readAllBytes());
	}

	/**
	 * Converts image file to matrix, resize, normalize values,
	 * convert to tensor type to prepare image for tensorflow model
	 */
	private static Tensor imageToTensor(byte[] imageBytes) {
		log.debug("Generating tensor from image data.");
		MatOfByte matOfBytes = new MatOfByte(imageBytes);
		Mat mat = Imgcodecs.imdecode(matOfBytes, Imgcodecs.IMREAD_COLOR); // or IMREAD_UNCHANGED ?

		float[][][][] newImageData;
		try {
			if (mat.empty()) {//invalid image / unable to process image
				throw new RuntimeException("Failed to decode image!");
			}
			//convert to color ordering model expects
			Imgproc.cvtColor(mat, mat, Imgproc.COLOR_BGR2RGB);
			//resize image. this is bad for upscaling, but unlikely to get below 224x224, IMO
			Imgproc.resize(mat, mat, MODEL_IMAGE_SIZE, 0, 0, Imgproc.INTER_AREA);
			//convert to floating points, normalize values
			mat.convertTo(mat, CvType.CV_32FC3, 1.0 / 255.0);

			float[] imageData = new float[(int) (mat.total() * mat.channels())];

			mat.get(0, 0, imageData);

			// Reshape the flat [H*W*C] array into [1][H][W][C]
			newImageData = new float[1][][][];
			int h = (int) MODEL_IMAGE_SIZE.height, w = (int) MODEL_IMAGE_SIZE.width;
			newImageData[0] = new float[h][w][3];
			for (int i = 0; i < h; i++) {
				for (int j = 0; j < w; j++) {
					System.arraycopy(imageData, (i * w + j) * 3, newImageData[0][i][j], 0, 3);
				}
			}
		} finally {
			matOfBytes.release();
			mat.release();
		}

		return TFloat32.tensorOf(StdArrays.ndCopyOf(newImageData));
	}

	/**
	 * Gets the similarity between two feature vectors.
	 * <p>
	 * Converts the two feature vector arrays to Mat, performs cosine similarity.
	 *
	 * @return a similarity score between 0 and 1, higher being closer in similarity.
	 */
	public double cosineSimilarity(float[] img1, float[] img2) {
		if(img1 == null){
			throw new NullPointerException("Image 1 feature vector given was null.");
		}
		if(img2 == null){
			throw new NullPointerException("Image 2 feature vector given was null.");
		}
		if (img1.length != FEATURE_VECTOR_SIZE) {
			throw new IllegalArgumentException("Image 1 feature vector was not the expected length.");
		}
		if (img2.length != FEATURE_VECTOR_SIZE) {
			throw new IllegalArgumentException("Image 2 feature vector was not the expected length.");
		}

		double dotProd = 0.0;
		double mag1Sq = 0.0;
		double mag2Sq = 0.0;
		for (int i = 0; i < img1.length; i++) {
			float a = img1[i];
			float b = img2[i];
			dotProd += (double) a * b;
			mag1Sq += (double) a * a;
			mag2Sq += (double) b * b;
		}

		if (mag1Sq == 0.0 || mag2Sq == 0.0) {
			return 0.0;
		}
		return ((dotProd / (Math.sqrt(mag1Sq) * Math.sqrt(mag2Sq))) + 1.0) / 2.0;
	}
}
