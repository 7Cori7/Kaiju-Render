const jwt = require('jsonwebtoken');
const User = require('../models/user');
const { conectarDB } = require('../helpers/db');

//*OBTENER EL USUARIO DE UNA COOKIE (null si no hay una sesión válida):
const obtenerSesion = async (req, cookie, cliente) => {

    const token = req.cookies[cookie];

    if(!token) return null;

    let id;

    try{
        id = jwt.verify(token, process.env.SECRET_JWT).id;
    }catch(error){
        return null;
    }

    if(!id) return null;

    await conectarDB();

    const usuario = await User.findById(id);

    //El token no dice si es cliente o admin, por eso se comprueba en la BD:
    if(!usuario || !usuario.verified || usuario.cliente !== cliente) return null;

    return usuario;

};

const obtenerCliente = req => obtenerSesion(req, 'jwt', true);
const obtenerAdmin = req => obtenerSesion(req, 'squid', false);

const errorServidor = (res, error) => {
    console.log(error);
    return res.status(503).json({error:'Hubo un error, intente de nuevo'});
};


//*PROTEGER PÁGINAS (redireccionan):
const requireAuth = async (req, res, next) => {

    try{
        if(!await obtenerCliente(req)) return res.redirect('/login');
    }catch(error){
        return errorServidor(res, error);
    }

    next();

};

const adminAuth = async (req, res, next) => {

    try{
        if(!await obtenerAdmin(req)) return res.redirect('/');
    }catch(error){
        return errorServidor(res, error);
    }

    next();

};

//Autenticar pedido:
const pedidoAuth = (req, res, next) => {

    try{
        jwt.verify(req.cookies.pedido, process.env.SECRET_JWT);
    }catch(error){
        return res.redirect('/');
    }

    next();

};


//*PROTEGER LA API (responden con error):
const apiCliente = async (req, res, next) => {

    try{
        req.usuario = await obtenerCliente(req);
    }catch(error){
        return errorServidor(res, error);
    }

    if(!req.usuario) return res.status(401).json({error:'Debe iniciar sesión'});

    next();

};

const apiAdmin = async (req, res, next) => {

    try{
        req.admin = await obtenerAdmin(req);
    }catch(error){
        return errorServidor(res, error);
    }

    if(!req.admin) return res.status(401).json({error:'No autorizado'});

    next();

};

//Cliente o admin (cada ruta decide lo que puede ver cada uno):
const apiSesion = async (req, res, next) => {

    try{
        req.admin = await obtenerAdmin(req);
        req.usuario = await obtenerCliente(req);
    }catch(error){
        return errorServidor(res, error);
    }

    if(!req.admin && !req.usuario) return res.status(401).json({error:'Debe iniciar sesión'});

    next();

};

module.exports = { requireAuth, adminAuth, pedidoAuth, apiCliente, apiAdmin, apiSesion, obtenerCliente, obtenerAdmin };
