const dolarApiRouter = require('express').Router();
const axios = require('axios');

dolarApiRouter.get('/monitor-dolar', async (req, res) => {

    try{

        //Tasa oficial (BCV):
        const { data } = await axios.get('https://ve.dolarapi.com/v1/dolares/oficial', { timeout: 5000 });

        if(!(data.promedio > 0)) throw new Error('Tasa no disponible');

        return res.status(200).json({ ok: true, data: { bcv: { price: data.promedio } } });

    }catch(error){

        console.log(error.message);
        return res.status(400).json({error:'Hubo un error'});

    }
    

});

module.exports = dolarApiRouter;