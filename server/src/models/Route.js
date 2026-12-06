const mongoose = require('mongoose');

const RouteStopSchema = new mongoose.Schema(
  {
    stopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stop', required: true },
    name: { type: String, required: true },
    order: { type: Number, required: true }
  },
  { _id: false }
);

const RouteSchema = new mongoose.Schema(
  {
    routeId: { type: Number, required: true },
    code: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    categoryName: { type: String, required: true },
    categoryShort: { type: String, default: null },
    fare: {
      min: { type: Number, required: true },
      max: { type: Number, required: true },
      currency: { type: String, default: 'PKR' },
      isEstimate: { type: Boolean, default: true }
    },
    origin: {
      stopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stop', required: true },
      name: { type: String, required: true }
    },
    destination: {
      stopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stop', required: true },
      name: { type: String, required: true }
    },
    stops: { type: [RouteStopSchema], required: true },
    stopIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Stop', required: true },
    stopCount: { type: Number, required: true },
    isBidirectional: { type: Boolean, default: true },
    isCircular: { type: Boolean, default: false },
    womenOnly: { type: Boolean, default: false },
    hours: {
      first: { type: String, default: null },
      last: { type: String, default: null },
      frequencyMin: { type: Number, default: null }
    },
    isActive: { type: Boolean, default: true },
    dataNote: { type: String, default: null },
    source: { type: String, default: 'rastayaar.com' }
  },
  { timestamps: true, collection: process.env.ROUTES_COLLECTION || 'bus_routes_v2' }
);

RouteSchema.index({ category: 1, code: 1 }, { unique: true });
RouteSchema.index({ stopIds: 1 });
RouteSchema.index({ category: 1, isActive: 1 });
RouteSchema.index({ womenOnly: 1, isActive: 1 });

module.exports = mongoose.model('Route', RouteSchema);
