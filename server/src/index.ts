import app from "./app.js";

const PORT = parseInt(process.env.PORT || "3001", 10);

app.listen(PORT, (error?: Error) => {
  if (error) throw error;
  console.log(`
  =============================================
     ScholarSync API
     Running on http://localhost:${PORT}
     Environment: ${process.env.NODE_ENV || "development"}
  =============================================
  `);
});
