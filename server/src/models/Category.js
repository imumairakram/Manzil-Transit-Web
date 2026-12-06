const mongoose = require('mongoose');

const CategorySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    nameUr: { type: String, default: null },
    shortName: { type: String, required: true },
    group: {
      type: String,
      required: true,
      enum: ['red', 'ev', 'pink', 'brt', 'double_decker', 'local', 'other']
    },
    fareRange: {
      min: { type: Number, required: true },
      max: { type: Number, required: true },
      currency: { type: String, default: 'PKR' }
    },
    womenOnly: { type: Boolean, default: false },
    sortOrder: { type: Number, required: true },
    routeCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true, collection: 'categories' }
);

CategorySchema.index({ sortOrder: 1 });

module.exports = mongoose.model('Category', CategorySchema);
