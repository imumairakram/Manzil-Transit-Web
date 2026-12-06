const mongoose = require('mongoose');

const StopSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    nameUr: { type: String, default: null },
    aliases: { type: [String], default: [] },
    normalized: { type: String, required: true, unique: true },
    searchTerms: { type: [String], default: [] },
    routeIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    routeCount: { type: Number, default: 0 },
    relatedStopIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Stop', default: [] },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true, collection: 'stops' }
);

StopSchema.index({ searchTerms: 1 });
StopSchema.index({ name: 'text', aliases: 'text' });

module.exports = mongoose.model('Stop', StopSchema);
