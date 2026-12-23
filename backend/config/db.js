const mongoose = require("mongoose");
module.exports = async (uri) => {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    autoIndex: false,
  });
  await Promise.all([
    require("../models/User").createIndexes(),
    require("../models/Note").createIndexes(),
  ]);
};
