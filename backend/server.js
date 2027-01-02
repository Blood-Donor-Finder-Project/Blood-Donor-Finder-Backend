
const app = require("./src/app");

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
    console.log(`Blood Donor Finder server is running on http://localhost:${PORT}`);
});
