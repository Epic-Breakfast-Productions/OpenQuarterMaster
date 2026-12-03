package tech.ebp.oqm.plugin.imageSearch.model.search.results;

import lombok.*;
import lombok.extern.slf4j.Slf4j;

import java.util.Comparator;
import java.util.Optional;
import java.util.TreeSet;

/**
 * Thread-safe accumulator for image-search results across multiple items.
 * <p>
 * Each call to {@link #add(ImageFinding)} adds a similarity score for an item-image pair.
 * Scores are grouped by item and capped at a configurable threshold so memory stays bounded.
 *
 * <h3>Example</h3>
 * <pre>{@code
 * SearchResults results = SearchResults.builder()
 *     .numImageResultsThreshold(50)
 *     .build();
 *
 * for (ImageFinding f : findings) {
 *     results.add(f);
 * }
 *
 * }</pre>
 */
@Slf4j
@Data
@Setter(AccessLevel.PROTECTED)
public class SearchResults {

	/**
	 * Results for the search.
	 */
	private TreeSet<SearchResult> results = new TreeSet<>(Comparator.reverseOrder());

	private final long numItemResultsMax;
	private final long numImagesPerItemMax;

	private long numItemResultsTotal = 0;
	private long numImageResultsTotal = 0;
	private long numImageResults = 0;

	private double avgScore = 0;
	private double maxScore = 0;
	private double minScore = 0;

	@Builder
	public SearchResults(long numItemResultsMax, long numImagesPerItemMax) {
		if (numItemResultsMax <= 0) {
			throw new IllegalArgumentException("Num Item Results Max must be at least 1.");
		}
		if (numImagesPerItemMax <= 0) {
			throw new IllegalArgumentException("Num Images Per Item Max must be at least 1.");
		}

		this.numItemResultsMax = numItemResultsMax;
		this.numImagesPerItemMax = numImagesPerItemMax;
	}

	public int getNumItems() {
		return this.results.size();
	}

	/**
	 * Recalculates aggregate statistics (average, max, min score)
	 * from the current set of results. Called automatically after each add.
	 */
	private void recalculate() {
		this.avgScore = this.results.stream()
			.mapToDouble(SearchResult::getAvgScore)
			.average().orElse(0);
		this.maxScore = this.results.stream()
			.mapToDouble(SearchResult::getMaxScore)
			.max().orElse(0);
		this.minScore = this.results.stream()
			.mapToDouble(SearchResult::getMinScore)
			.min().orElse(0);
	}

	/**
	 * Adds a single image finding (item-image score pair) to the results.
	 * <p>
	 * Scores are grouped by item ID. If the total number of retained
	 * item-image entries exceeds the configured threshold, the lowest-scoring
	 * entries are evicted. Aggregate stats are recalculated after each add.
	 *
	 * @param f the finding to add; must not be null
	 */
	public synchronized void add(@NonNull ImageFinding f) {
		Optional<SearchResult> resultOp = this.results.stream()
			.filter(r -> r.getItemId().equals(f.itemId))
			.findFirst();

		SearchResult curItemResult;
		if (resultOp.isPresent()) {
			curItemResult = resultOp.get();
			this.results.remove(curItemResult);
		} else {
			this.numItemResultsTotal++;
			curItemResult = SearchResult.builder()
				.itemId(f.getItemId())
				.build();
		}

		this.results.remove(curItemResult);

		try {
			curItemResult.addScore(f.toImageModel());

			if (curItemResult.getImages().size() > this.numImagesPerItemMax) {
				curItemResult.removeMin();
			} else {
				this.numImageResults++;
			}
		} finally {
			this.results.add(curItemResult);
		}

		this.numImageResultsTotal++;

		this.cullItemResults();
		this.recalculate();
	}

	private void cullItemResults() {
		while (this.results.size() > this.numItemResultsMax) {
			Optional<SearchResult> rOp = this.results.stream().min(Comparator.comparingDouble(SearchResult::getMinScore));

			if (rOp.isEmpty()) {
				throw new IllegalStateException("Failed to find a minimum valued result. Should not happen.");
			}

			SearchResult result = rOp.get();

			if (!result.hasImages()) {
				throw new IllegalStateException("Current item result chosen to cull from is empty. Should not happen.");
			}

			if (result.getNumResults() == 1) {
				if (!this.results.remove(result)) {
					throw new IllegalStateException("Failed to remove empty item result. Should not happen.");
				}
			}

			result.removeMin();

			this.numImageResults -= result.getNumResults();
		}
	}
}
