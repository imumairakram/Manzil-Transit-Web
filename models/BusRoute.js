const mongoose = require('mongoose');

const BusRouteSchema = new mongoose.Schema({
  routeId: {
    type: Number,
    required: true,
    unique: true
  },
  code: {
    type: String,
    required: true,
    index: true // e.g. "R-1", "Green Line", "W-11"
  },
  slug: {
    type: String,
    required: true,
    unique: true // e.g. "r-1", "green-line"
  },
  category: {
    type: String,
    required: true,
    enum: ['red_bus', 'ev_bus', 'pink_bus', 'brt', 'double_decker', 'mini_bus', 'coach', 'named_route', 'other'],
    index: true
  },
  categoryName: {
    type: String, // e.g. "Red Bus (Peoples Bus)"
    required: true
  },
  categoryShort: {
    type: String // e.g. "Red Bus", "BRT", "Mini"
  },
  fare: {
    type: String // e.g. "Estimated Rs. 80 – 120"
  },
  origin: {
    type: String, // Pehla stop
    required: true
  },
  destination: {
    type: String, // Aakhri stop
    required: true
  },
  totalStops: {
    type: Number,
    required: true
  },
  stops: {
    type: [String], // Array of all stops
    required: true,
    index: true // Is se Stop search fast ho jata hai
  },
  bidirectional: {
    type: Boolean,
    default: true
  },
  dataNote: {
    type: String,
    default: null
  },
  source: {
    type: String,
    default: 'rastayaar.com'
  }
}, {
  timestamps: true
});

// Text index banayein taake stops aur route code me keyword search fast ho
BusRouteSchema.index({ code: 'text', stops: 'text' });

module.exports = mongoose.model('BusRoute', BusRouteSchema);

