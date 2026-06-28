// Force IPv4 first for DNS resolution to prevent Windows DNS lookup failures
const dns = require('dns');
if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder('ipv4first');
}

// Intercept mongoose require calls to use our local mock database
const moduleAlias = require('module');
const originalRequire = moduleAlias.prototype.require;
const path = require('path');
const mockMongoosePath = path.resolve(__dirname, '../database/mockMongoose');

moduleAlias.prototype.require = function(reqPath) {
    if (reqPath === 'mongoose') {
        return originalRequire.call(this, mockMongoosePath);
    }
    return originalRequire.apply(this, arguments);
};

const express = require('express');
const dotenv = require('dotenv');
const connectDB = require('../database/mongodb');

// Load env vars
dotenv.config();

const expressLayouts = require('express-ejs-layouts');

// Connect to database
connectDB();

const app = express();

// Body parser
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// EJS
app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../client/templates'));
app.set('layout', 'base');

// Static folder
app.use(express.static(path.join(__dirname, '../client/assets')));
app.use(express.static(path.join(__dirname, '../static')));

// Routes
const toolsRouter = require('./routes/tools');
app.use('/', toolsRouter);

const jwt = require('jsonwebtoken');
const User = require('./models/User');

app.get('/', async (req, res) => {
    let loggedInUser = null;
    const rc = req.headers.cookie;
    let token = null;
    if (rc) {
        rc.split(';').forEach(cookie => {
            const parts = cookie.split('=');
            if (parts.shift().trim() === 'token') {
                token = decodeURI(parts.join('='));
            }
        });
    }
    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
            loggedInUser = await User.findById(decoded.id).select('-password');
        } catch (e) {}
    }
    res.render('index', { activePage: 'home', user: loggedInUser });
});

app.get('/dashboard', (req, res) => {
    res.render('dashboard', { 
        activePage: 'dashboard', 
        user: { name: 'Admin User' } 
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});
