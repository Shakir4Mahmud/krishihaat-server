// Adds more open harvest batches. It does not delete or change any old data.
import { connectDatabases, disconnectDatabases } from "../config/db.js";
import { User } from "../modules/user/user.model.js";
import { Crop } from "../modules/crop/crop.model.js";
import { Batch } from "../modules/batch/batch.model.js";

// [district, crop name, photo, price per kg, total kg]
const newBatches = [
  ["Rajshahi", "Khirsapati Lychee", "lychee-naogaon", 190, 700],
  ["Rajshahi", "Thai Guava", "guava-tangail", 100, 900],
  ["Rajshahi", "BARI Tomato", "tomato-gazipur", 46, 1100],
  ["Naogaon", "Himsagar Mango", "mango-rajshahi", 125, 1400],
  ["Naogaon", "Lalmonirhat Potato", "potato-rangpur", 39, 2200],
  ["Naogaon", "Bogura Green Chilli", "chilli-bogra", 170, 350],
  ["Satkhira", "Padma River Fish", "fish-rajbari", 330, 450],
  ["Satkhira", "Pabna Fresh Cow Milk", "milk-sirajganj", 82, 400],
  ["Satkhira", "Himsagar Mango", "mango-chapai-nawabganj", 130, 1000],
  ["Natore", "Himsagar Mango", "mango-rajshahi", 118, 1600],
  ["Natore", "Cumilla Ginger", "ginger-comilla", 155, 600],
  ["Natore", "Khirsapati Lychee", "lychee-naogaon", 175, 500],
  ["Tangail", "Singnath Brinjal", "brinjal-natore", 54, 800],
  ["Tangail", "Pabna Fresh Cow Milk", "milk-pabna", 84, 450],
  ["Tangail", "Chinigura Rice", "rice-natore", 98, 1800],
  ["Rangpur", "Chinigura Rice", "rice-naogaon", 93, 1500],
  ["Rangpur", "BARI Tomato", "tomato-khulna", 44, 900],
  ["Rangpur", "Cumilla Ginger", "ginger-comilla", 148, 550],
  ["Khulna", "Padma River Fish", "fish-faridpur", 345, 380],
  ["Khulna", "Singnath Brinjal", "brinjal-gazipur", 56, 700],
  ["Khulna", "Thai Guava", "guava-jashore", 108, 650],
  ["Gazipur", "Honey Queen Pineapple", "pineapple-tangail", 138, 600],
  ["Gazipur", "Bogura Green Chilli", "chilli-rangpur", 172, 320],
  ["Gazipur", "Thai Guava", "guava-tangail", 112, 500],
];

async function main() {
  await connectDatabases();

  const operator = await User.findOne({ email: "operator1@krishihaat.test" }).lean();
  if (!operator) {
    throw new Error("operator1@krishihaat.test was not found in this database");
  }

  let added = 0;
  for (let index = 0; index < newBatches.length; index++) {
    const [district, cropName, photo, pricePerKg, totalKg] = newBatches[index];
    const crop = await Crop.findOne({ name: cropName }).lean();
    const title = `${cropName} — ${district} fresh batch`;
    const oldBatch = await Batch.findOne({ title });

    if (!crop || oldBatch) {
      continue;
    }

    const harvestDate = new Date();
    harvestDate.setDate(harvestDate.getDate() + 10 + index);

    await Batch.create({
      cropId: crop._id,
      cropName: crop.name,
      category: crop.category,
      title,
      description: `Fresh ${cropName} from ${district}, packed by a verified farmer group.`,
      image: `/images/batches/${photo}.jpg`,
      district,
      harvestDate,
      totalKg,
      availableKg: totalKg,
      pricePerKg,
      minOrderKg: 2,
      deliveryCharge: 60,
      status: "open",
      operatorName: operator.name,
      operatorEmail: operator.email,
      farmName: operator.farmName,
    });
    added = added + 1;
  }

  console.info(`Added ${added} new batches`);
  await disconnectDatabases();
}

main().catch(async (error) => {
  console.error("Could not add batches:", error.message);
  await disconnectDatabases().catch(() => {});
  process.exit(1);
});