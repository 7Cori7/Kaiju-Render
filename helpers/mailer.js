const nodemailer = require("nodemailer");

//*TRANSPORTER PARA MANDAR CORREOS CON NODEMAILER:
const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASSWORD
    }
});

module.exports = transporter;