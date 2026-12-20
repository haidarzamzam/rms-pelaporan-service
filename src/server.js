require('dotenv').config();
const app = require('./app');

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`RMS Modul Pelaporan berjalan di http://localhost:${port}`);
  console.log(`API Gateway: http://localhost:${port}/api/v1`);
});
