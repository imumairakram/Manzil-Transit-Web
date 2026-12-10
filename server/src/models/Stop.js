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
    location: {
      type: {
        type: String,
        enum: ['Point']
      },
      coordinates: {
        type: [Number],
        default: undefined
      }
    },
    locationSource: { type: String, enum: ['osm', 'manual', 'interpolated'], default: undefined },
    locationConfidence: {
      type: String,
      enum: ['high', 'medium', 'route-consistent', 'estimated', 'manual'],
      default: undefined
    },
    forWalking: { type: Boolean, default: undefined },
    locationUpdatedAt: { type: Date, default: undefined },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true, collection: 'stops' }
);

StopSchema.index({ searchTerms: 1 });
StopSchema.index({ name: 'text', aliases: 'text' });
StopSchema.index({ location: '2dsphere' }, { sparse: true });

module.exports = mongoose.model('Stop', StopSchema);
