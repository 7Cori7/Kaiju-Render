const mongoose = require('mongoose');

let conexion = null;

//*CONECTAR A MONGODB (se reutiliza la conexion, y si falla se intenta de nuevo en la siguiente peticion):
const conectarDB = () => {

    if(!conexion){

        conexion = mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch(error => {
            conexion = null;
            throw error;
        });

    }

    return conexion;

};

//Esperar la conexion antes de usar la base de datos:
const requireDB = async (req, res, next) => {

    try{
        await conectarDB();
    }catch(error){
        console.log(error);
        return res.status(503).json({error:'No se pudo conectar a la base de datos, intente de nuevo'});
    }

    next();

};

module.exports = { conectarDB, requireDB };
