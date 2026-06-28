const mongoose = require('mongoose');

const PredictionSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    caption: String,
    hashtags: String,
    content_type: String,
    posting_time: String,
    industry: String,
    virality_score: Number,
    reach: Number,
    likes: Number,
    comments: Number,
    shares: Number,
    saves: Number,
    engagement_rate: Number,
    performance_category: String,
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Prediction', PredictionSchema);
