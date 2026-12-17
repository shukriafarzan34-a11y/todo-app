import express from "express";
import "dotenv/config";
import mongoose from "mongoose";
import ejs from "ejs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Create Express application
const app = express();
const PORT = process.env.PORT || 4000;

// Configure EJS and static files
// Explicit engine and absolute paths so Vercel bundles EJS and the views
app.engine("ejs", ejs.renderFile);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));

// Reuse one database connection (Vercel may not keep the server running)
let connection;
function connectDB() {
  connection ??= mongoose.connect(process.env.MONGO_URI).catch((error) => {
    connection = undefined; // retry on the next request
    throw error;
  });
  return connection;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message);
    res.status(500).send("Database connection failed.");
  }
});

// Return a trimmed string, or "" for missing or non-text input
const clean = (value) => (typeof value === "string" ? value.trim() : "");

// Todo database structure
const todoSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    default: "",
    trim: true,
  },
  date: {
    type: Date,
    default: Date.now,
  },
});

const Todo = mongoose.model("Todo", todoSchema);

// Read todos and search by title or description
app.get("/", async (req, res) => {
  try {
    const search = clean(req.query.search);
    let todos;

    if (search) {
      // Treat characters such as ( * ? as plain text, not regex syntax
      const pattern = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      todos = await Todo.find({
        $or: [
          { title: { $regex: pattern, $options: "i" } },
          { description: { $regex: pattern, $options: "i" } },
        ],
      }).sort({ date: -1 });
    } else {
      todos = await Todo.find().sort({ date: -1 });
    }

    res.render("home", { todos, search });
  } catch (error) {
    console.error("Error loading todos:", error);
    res.status(500).send("Unable to load todos.");
  }
});

// Insert a new todo
app.post("/todo", async (req, res) => {
  try {
    const title = clean(req.body?.title);
    const description = clean(req.body?.description);

    if (!title) {
      return res.status(400).send("Title is required.");
    }

    await Todo.create({ title, description });
    res.redirect("/");
  } catch (error) {
    console.error("Error creating todo:", error);
    res.status(500).send("Unable to create todo.");
  }
});

// Update an existing todo
app.post("/todo/:id", async (req, res) => {
  try {
    const title = clean(req.body?.title);
    const description = clean(req.body?.description);

    if (!title) {
      return res.status(400).send("Title is required.");
    }

    await Todo.findByIdAndUpdate(
      req.params.id,
      { title, description },
      { runValidators: true }
    );
    res.redirect("/");
  } catch (error) {
    console.error("Error updating todo:", error);
    res.status(500).send("Error updating todo.");
  }
});

// Delete a todo
app.delete("/todo/:id", async (req, res) => {
  try {
    await Todo.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error deleting todo:", error);
    res.status(500).json({ success: false });
  }
});

// Start a local server; on Vercel the exported app is used instead
if (!process.env.VERCEL) {
  connectDB()
    .then(() => {
      console.log("Connected to database");
      app.listen(PORT, () => {
        console.log(`Server is running at http://localhost:${PORT}`);
      });
    })
    .catch((error) => {
      console.error("Database connection failed:", error.message);
    });
}

export default app;
