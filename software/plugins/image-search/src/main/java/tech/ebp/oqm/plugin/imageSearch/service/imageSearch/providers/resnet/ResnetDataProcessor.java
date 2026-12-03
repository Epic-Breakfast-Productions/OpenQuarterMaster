package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import io.micrometer.core.instrument.MeterRegistry;
import io.opentelemetry.instrumentation.annotations.WithSpan;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import nu.pattern.OpenCV;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.opencv.core.*;
import org.opencv.imgcodecs.Imgcodecs;
import org.opencv.imgproc.Imgproc;
import org.tensorflow.Result;
import org.tensorflow.SavedModelBundle;
import org.tensorflow.Session;
import org.tensorflow.Tensor;
import org.tensorflow.ndarray.FloatNdArray;
import org.tensorflow.ndarray.StdArrays;
import org.tensorflow.types.TFloat32;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ResnetFeatureVectorGenerationFailedException;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.ImageSearchService;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;

/**
 * Class to handle the usage and math of the resnet model.
 */
@Slf4j
@ApplicationScoped
public class ResnetDataProcessor {
	public static final String inputTensorName = "serving_default_inputs";
	public static final String outputTensorName = "StatefulPartitionedCall";
	public static final Size modelImageSize = new Size(500, 500);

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

	/**
	 * Hook for healthcheck.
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
			Result outputTensor = model.session().runner().feed(inputTensorName, inputTensor).fetch(outputTensorName).run()
		) {
			return StdArrays.array2dCopyOf((FloatNdArray) outputTensor.get(0))[0];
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
		log.info("Generating tensor from image data.");
		MatOfByte matOfBytes = new MatOfByte(imageBytes);
		Mat mat = Imgcodecs.imdecode(matOfBytes, Imgcodecs.IMREAD_COLOR); // or IMREAD_UNCHANGED ?

		float[][][][] newImageData;
		try {
			if (mat.empty()) {//invalid image / unable to process image
				throw new RuntimeException("Failed to decode image!");
			}
			Imgproc.resize(mat, mat, modelImageSize);
			mat.convertTo(mat, CvType.CV_32FC3);
			Core.normalize(mat, mat, 0, 1, Core.NORM_MINMAX);
			float[] imageData = new float[(int) (mat.total() * mat.channels())];
			mat.get(0, 0, imageData);
			int heightVal = (int) modelImageSize.height;
			int widthVal = (int) modelImageSize.width;

			int oldIter = 0;
			newImageData = new float[1][heightVal][widthVal][3];
			for (int i = 0; i < heightVal; i++) {
				for (int j = 0; j < widthVal; j++) {
					for (int k = 0; k < 3; k++) {
						newImageData[0][i][j][k] = imageData[oldIter];
						oldIter++;
					}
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
	 * Returns a similarity score between 0 and 1
	 */
	public double cosineSimilarity(float[] img1, float[] img2) {
		Mat img1Mat = convertFloatArrtoMat(img1);
		Mat img2Mat = convertFloatArrtoMat(img2);

		try {
			double dotProd = img1Mat.dot(img2Mat);
			double mag1 = Core.norm(img1Mat, Core.NORM_L2);
			double mag2 = Core.norm(img2Mat, Core.NORM_L2);
			if (mag1 != 0.0 && mag2 != 0.0) {
				return ((dotProd / (mag1 * mag2)) + 1.0) / 2.0;
			}
			return 0.0;
		} finally {
			img1Mat.release();
			img2Mat.release();
		}
	}

	/**
	 * Converts the float[] type image feature vectors to type Mat from the OpenCV
	 * library, easier and more efficient math
	 */
	private static Mat convertFloatArrtoMat(float[] arr) {
		Mat newMat = new Mat(1, arr.length, CvType.CV_32F);
		newMat.put(0, 0, arr);
		return newMat;
	}
}
