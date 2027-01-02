package tech.ebp.oqm.core.api.service.mongo.utils.codecs;

import jakarta.inject.Singleton;
import lombok.extern.slf4j.Slf4j;
import org.bson.BsonReader;
import org.bson.BsonType;
import org.bson.BsonWriter;
import org.bson.codecs.Codec;
import org.bson.codecs.DecoderContext;
import org.bson.codecs.EncoderContext;

import javax.money.Monetary;
import javax.money.MonetaryAmount;
import javax.money.MonetaryAmountFactory;
import java.text.NumberFormat;
import java.text.ParseException;

/**
 * MonetaryAmount -> {
 *             "valueDouble": 5000000.75,
 *             "valueStr": "5,000,000.75",
 *             "currency": "USD"
 *           }
 */
@Slf4j
@Singleton
public class MonetaryAmountCodec implements Codec<MonetaryAmount> {
	private static final NumberFormat NUMBER_FORMATTER = NumberFormat.getInstance();

	@Override
	public MonetaryAmount decode(BsonReader bsonReader, DecoderContext decoderContext) {
		MonetaryAmountFactory<?> amountFactory = Monetary.getDefaultAmountFactory();

		bsonReader.readStartDocument();
		while (bsonReader.readBsonType() != BsonType.END_OF_DOCUMENT) {
			String fieldName = bsonReader.readName();
			if (fieldName.equals("valueStr")) {
				String numberStr = bsonReader.readString();
				try {
					amountFactory.setNumber(NUMBER_FORMATTER.parse(numberStr));
				} catch(ParseException e) {
					throw new RuntimeException("Failed to parse number: " + numberStr, e);
				}
			} else if (fieldName.equals("currency")) {
				amountFactory.setCurrency(bsonReader.readString());
			} if (fieldName.equals("valueDouble")) {
				bsonReader.readDouble();//needed to clear object
			}
		}
		bsonReader.readEndDocument();

		MonetaryAmount amount = amountFactory.create();

		return amount;
	}

	@Override
	public void encode(BsonWriter bsonWriter, MonetaryAmount amount, EncoderContext encoderContext) {
		bsonWriter.writeStartDocument();
		bsonWriter.writeDouble("valueDouble", amount.getNumber().doubleValue());
		bsonWriter.writeString("valueStr", NUMBER_FORMATTER.format(amount.getNumber()));
		bsonWriter.writeString("currency", amount.getCurrency().getCurrencyCode());
		bsonWriter.writeEndDocument();
	}

	@Override
	public Class<MonetaryAmount> getEncoderClass() {
		return MonetaryAmount.class;
	}
}
