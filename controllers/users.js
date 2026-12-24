//*CONTROLADOR DEL USUARIO:
const userRouter = require('express').Router();
const transporter = require('../helpers/mailer');
const User = require('../models/user');
const jwt = require('jsonwebtoken');
const { apiCliente, apiAdmin, apiSesion, obtenerCliente, obtenerAdmin } = require('../middleware/authMiddleware');

//*FUNCION PARA CREAR TOKEN DE JWT:
const maxAge = 3 * 24 * 60 * 60;
const crearToken = (id) => {
  return jwt.sign({ id }, process.env.SECRET_JWT, { expiresIn: maxAge });
}

//*REGISTRAR USUARIO:
userRouter.post('/', async (request, response) => {
    
    const { name, email, password } = request.body

    if(!name || !email || !password){

        //NOTIFICACION DE ERROR:
        return response.status(400).json({error:'Todos los campos son requeridos'});

    }

    //Solo un admin puede crear otro admin:
    const cliente = !(request.body.cliente === false && await obtenerAdmin(request));

    const existente = await User.findOne({email: email});

    if(existente && existente.verified){

      return response.status(400).json({error:'El correo ya está registrado'});

    }else{

        const website_url = process.env.KAIJU_URL;

        //Si ya existe pero no está verificado, se actualiza con los datos nuevos:
        const usuario = existente || new User();
        const codigo = usuario.crearCodigo();
        
        //*FUNCION PARA MANDAR CORREOS:
        async function mandarCorreo() {

            const info = await transporter.sendMail({
              from: `Kaiju Sushi-Bar ${process.env.EMAIL}`, 
              to: email, 
              subject: "Verifica tu correo", 
              text: `Bienvenid@ ${name}!
                Verifica tu correo electrónico para que puedas iniciar sesión en nuestro sistema correctamente.
                Por favor abre el siguiente enlace (vence en 24 horas):
                ${website_url}/api/users/confirm/${codigo}
              `,
              html: `<p><b>Bienvenid@ ${name}!</b>
                <br>
                Verifica tu correo electrónico para que puedas iniciar sesión en nuestro sistema correctamente.
                <br>
                Por favor dale click al siguiente enlace para poder verificar tu cuenta:
                <br>
                <a href="${website_url}/api/users/confirm/${codigo}" target="_blank">Autenticar tu cuenta</a>
                <br>
                El enlace vence en 24 horas.
                </p>
              `, 
            });

            console.log("Se envió el correo de forma exitosa!", info.messageId);
        };

        //Si el correo falla no se guarda el usuario, para que pueda intentarlo de nuevo:
        try{
          await mandarCorreo();
        }catch(error){
          console.error(error);
          return response.status(500).json({error:'No se pudo enviar el correo de verificación, intente más tarde'});
        }


        //*GUARDAR EL USUARIO EN LA BD:
        usuario.name = name;

        usuario.email = email;

        usuario.cliente = cliente;

        usuario.setPassword(password);

        async function guardarUser(){
          await usuario.save();
        };

        try{
          await guardarUser();
        }catch(error){
          console.error(error);
          return response.status(500).json({error:'Error al guardar el usuario'});
        }

        //NOTIFICACION:
        return response.status(200).json({message:'Se ha enviado un correo para verificar su usuario'});
    }

});


//*CONFIRMAR EL CORREO (registro o cambio de correo):
userRouter.get('/confirm/:codigo', async (req,res) => {

  try {

    const usuario = await User.buscarPorCodigo(req.params.codigo);

    if(!usuario){

      return res.status(400).send('El enlace no es válido, ya se usó o venció. Si todavía no ha confirmado su cuenta, regístrese de nuevo con el mismo correo para recibir otro enlace.');

    }

    if(usuario.emailNuevo){

      if(await User.exists({email: usuario.emailNuevo})) return res.status(400).send('Error: El correo ya está registrado');

      usuario.email = usuario.emailNuevo;

    }

    usuario.verified = true;
    usuario.emailNuevo = undefined;
    usuario.codigoHash = undefined;
    usuario.codigoExpira = undefined;

    await usuario.save();

    return res.redirect('/confirmar');

  } catch (error) {

    console.log(error)
    return res.status(400).json({error:'Error al confirmar usuario'});
  }
  
});


//*VALIDAR EL LOGIN:
userRouter.post('/login', async (req,res) => {

  const {email, password} = req.body;

  try{

    //EXTRAER DE LA BD:
    const usuario = await User.findOne({ email });

    //VALIDAR:
    if( !email || !password ){

      return res.status(400).json({error:'Todos los campos son requeridos'});

    }else if( !usuario ){

      return res.status(400).json({error:'El correo es incorrecto'});

    }else if( !usuario.verified ){

      return res.status(400).json({error:'El usuario no está autentificado. Por favor, verifique la bandeja de entrada de su correo electrónico'});

    }else{
      
      //comprobar el password
      if(usuario.validPassword(password)){

        //comprobar si es user o admin
        if( usuario.cliente ){

          //Cookie del usuario:
          const token = crearToken(usuario.id);
          res.cookie('jwt', token, { httpOnly: true, maxAge: maxAge * 1000 });
  
          return res.status(200).json({ok:true, data:usuario.name, message:'Se ha loggeado correctamente'});
  
        }else{
  
          //Cookie del admin:
          const token = crearToken(usuario.id);
          res.cookie( 'squid', token, { httpOnly: true, maxAge: maxAge * 1000 });
  
          return res.status(200).json({message:'Se ha loggeado correctamente'});
  
        }

      }else{

        return res.status(400).json({error:'Password incorrecto'});

      }


    };

  }catch(error){

    console.log(error)
    return res.status(400).json({error:'Error al loggear el usuario'});

  }
  
  
});


//*USER LOGOUT
userRouter.get('/logout', (req, res) => {
  
  res.cookie('jwt', '', { maxAge: 1 }); //<--se reemplaza la cookie del usuario por otra con el mismo nombre que no tiene valor y expira en 1 milisegundo
  res.redirect('/');
  
});


//*ADMIN LOGOUT
userRouter.get('/cerrar', (req, res) => {
  
  res.cookie('squid', '', { maxAge: 1 }); //<--se reemplaza la cookie del usuario por otra con el mismo nombre que no tiene valor y expira en 1 milisegundo
  res.redirect('/');
  
});



//*OBTENER EL USUARIO(cookie):
userRouter.get('/galleta', async (req, res, next) => {

  try{

    const user = await obtenerCliente(req);

    if(!user) return next();

    return res.status(200).json({ ok: true, data: user });

  }catch(error){

    return res.status(400).json({error:'Hubo un error'});

  }

});


//*OBTENER ADMIN(cookie):
userRouter.get('/ikka', async (req, res, next) => {

  try{

    const user = await obtenerAdmin(req);

    if(!user) return next();

    return res.status(200).json({ ok: true, data: user.name });

  }catch(error){

    return res.status(400).json({error:'Hubo un error'});

  }

});

//*OBTENER ADMIN:
userRouter.get('/ikka-list', apiAdmin, async (req, res) => {

  try{

    const listaAd = await User.find({cliente: false});

    return res.status(200).json({ok: true, data: listaAd});

  }catch(error){

    return res.status(400).json({error:'Hubo un error'});

  }

});

//*EDITAR ADMIN:
userRouter.post('/edit-ikka', apiAdmin, async (req, res) => {

  try{

    const { name, email, password, id} = req.body;

    if(!name && !email && !password){

      return res.status(400).json({error:'Todos los campos no pueden estar vacios'});

    }else{

      const actualizarAdmin = await User.findOneAndUpdate({_id: String(id), cliente: false}, {name: name, email: email});

      await actualizarAdmin.save();

      if(password){

        actualizarAdmin.setPassword(password);

        await actualizarAdmin.save();

      }

      //Cookie para el admin:
      const token = crearToken(actualizarAdmin.id);
      res.cookie( 'squid', token, { httpOnly: true, maxAge: maxAge * 1000 });

      //NOTIFICACION:
      return res.status(200).json({message:'Se ha actualizado el admin correctamente'});

    }

  }catch(error){

    return res.status(400).json({error:'Hubo un error'});

  }

});


//*OBTENER LISTA DE USUARIOS:
userRouter.get('/lista-users', apiAdmin, async (req,res) => {

  try{

    const lista = await User.find().sort({name: 1});

    return res.status(200).json({ok: true, data: lista});
    
  }catch(error){

    return res.status(400).json({error:'Hubo un error'});

  }

});

//*EDITAR USUARIO:
userRouter.post('/edit-user', apiCliente, async (req, res) => {

    try{

      const { name, email, password, telefono } = req.body;

      if(!name && !email && !password && !telefono){

        return res.status(400).json({error:'Todos los campos no pueden estar vacios'});

      }else{

        const actualizarUser = req.usuario;
        const correo = email ? String(email).trim().toLowerCase() : actualizarUser.email;
        const cambiaCorreo = correo !== actualizarUser.email;

        if(cambiaCorreo){

          if(await User.exists({email: correo})) return res.status(400).json({error:'El correo ya está registrado'});

          //El correo no cambia hasta que se confirme desde el enlace:
          const codigo = actualizarUser.crearCodigo();
          const enlace = `${process.env.KAIJU_URL}/api/users/confirm/${codigo}`;

          actualizarUser.emailNuevo = correo;

          try{

            await transporter.sendMail({
              from: `Kaiju Sushi-Bar ${process.env.EMAIL}`,
              to: correo,
              subject: "Confirma tu nuevo correo",
              text: `Para usar este correo en tu cuenta de Kaiju Sushi-Bar abre el siguiente enlace (vence en 24 horas): ${enlace}`,
              html: `<p>Para usar este correo en tu cuenta de Kaiju Sushi-Bar dale click al siguiente enlace:
                <br>
                <a href="${enlace}" target="_blank">Confirmar correo</a>
                <br>
                El enlace vence en 24 horas. Si no fuiste tú, ignora este mensaje.
                </p>
              `,
            });

          }catch(error){

            console.error(error);
            return res.status(500).json({error:'No se pudo enviar el correo de confirmación, intente más tarde'});

          }

        }

        if(name) actualizarUser.name = name;

        if(telefono !== undefined) actualizarUser.telefono = telefono;

        if(password) actualizarUser.setPassword(password);

        await actualizarUser.save();

        //Cookie del usuario:
        const token = crearToken(actualizarUser.id);
        res.cookie('jwt', token, { httpOnly: true, maxAge: maxAge * 1000 });

        //NOTIFICACION:
        return res.status(200).json({message: cambiaCorreo ? 'Datos guardados. Confirme el nuevo correo desde el enlace que le enviamos' : 'Se ha actualizado el usuario correctamente'});

      }

    }catch(error){

      return res.status(400).json({error:'Hubo un error'});

    }
    

});


//*ELIMINAR USUARIO:
userRouter.post('/eliminar-user', apiSesion, async (req,res) => {

  //El cliente solo puede eliminar su propia cuenta:
  const id = req.admin ? String(req.body.id) : req.usuario.id;

  try{

    const usuario = await User.deleteOne({_id: id});

    return res.status(200).json({message:'Se ha eliminado la cuenta correctamente. Adiu!'});
    
  }catch(error){
    
    return res.status(400).json({error:'Hubo un error'});

  }

});

module.exports = userRouter;