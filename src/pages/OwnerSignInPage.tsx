import { authError } from '../lib/authErrors'
import { sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../firebase'
import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'

export default function OwnerSignInPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const handleSignIn = async () => {
    setMessage('')
    setLoading(true)
    try {
      await signIn(email, password)
      navigate('/owner-dashboard')
    } catch (error: any) {
      setMessage(authError(error, 'Could not sign in. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async () => {
    if (!email.trim()) return setMessage('Type your email above first, then tap Forgot password.')
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setMessage('If that email has an account, a reset link is on its way. Check spam too.')
    } catch (error) {
      setMessage(authError(error, 'Could not send the reset email. Please try again.'))
    }
  }

  return (
    <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,position:'relative',overflow:'hidden',background:'#08000F',fontFamily:'Inter,ui-sans-serif,system-ui,sans-serif',color:'#F6EEFF'}}>
      <div style={{position:'fixed',inset:0,background:'linear-gradient(135deg,rgba(191,0,255,0.18) 0%,transparent 45%),linear-gradient(315deg,rgba(130,0,200,0.14) 0%,transparent 45%)',pointerEvents:'none',zIndex:0}}/>
      <div style={{position:'relative',zIndex:1,width:'min(420px,100%)',display:'flex',flexDirection:'column',alignItems:'center',gap:28,padding:'48px 32px 40px',border:'1px solid rgba(191,0,255,0.18)',borderRadius:36,background:'rgba(10,2,18,0.88)',backdropFilter:'blur(20px)',boxShadow:'0 40px 100px rgba(0,0,0,0.6)'}}>

        <div style={{display:'inline-flex',alignItems:'center',fontSize:'clamp(32px,8vw,52px)',fontWeight:900,letterSpacing:'0.12em',textTransform:'uppercase',color:'#F6EEFF',lineHeight:1}}>
          <span>N</span>
          <span style={{position:'relative',width:'1em',height:'1em',display:'inline-block',verticalAlign:'middle'}}>
            <span style={{position:'absolute',inset:'0.06em',borderRadius:'50%',background:'linear-gradient(145deg,#E8C7FF 0%,#BF00FF 55%,#7F00AA 100%)',boxShadow:'0 0 32px rgba(191,0,255,0.7)'}}/>
            <span style={{position:'absolute',top:'0.06em',left:'0.14em',width:'0.88em',height:'0.88em',borderRadius:'50%',background:'#08000F',opacity:1}}/>
          </span>
          <span>CTU</span>
        </div>

        <div style={{width:48,height:3,background:'linear-gradient(90deg,#BF00FF,#7F00AA)',borderRadius:999,marginTop:-12}}/>

        <div style={{textAlign:'center',display:'flex',flexDirection:'column',gap:10,width:'100%'}}>
          <div style={{fontSize:'clamp(24px,6vw,36px)',fontWeight:900,lineHeight:1.05,color:'#F6EEFF'}}>Owner<br/><span style={{color:'#BF00FF'}}>access.</span></div>
          <div style={{fontSize:15,lineHeight:1.7,color:'rgba(246,238,255,0.55)',maxWidth:'26ch',margin:'0 auto'}}>Manage your club. Track your floor. Own the night.</div>
        </div>

        <div style={{width:'100%',display:'flex',flexDirection:'column',gap:14}}>
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            <label style={{fontSize:12,textTransform:'uppercase',letterSpacing:'0.16em',color:'rgba(246,238,255,0.5)'}}>Email</label>
            <input style={{width:'100%',height:58,borderRadius:16,border:'1px solid rgba(191,0,255,0.22)',background:'rgba(255,255,255,0.04)',color:'#F6EEFF',padding:'0 18px',fontSize:17,outline:'none',fontFamily:'inherit'}} type="email" placeholder="owner@yourclub.com" value={email} onChange={(e)=>setEmail(e.target.value)}/>
          </div>
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            <label style={{fontSize:12,textTransform:'uppercase',letterSpacing:'0.16em',color:'rgba(246,238,255,0.5)'}}>Password</label>
            <input style={{width:'100%',height:58,borderRadius:16,border:'1px solid rgba(191,0,255,0.22)',background:'rgba(255,255,255,0.04)',color:'#F6EEFF',padding:'0 18px',fontSize:17,outline:'none',fontFamily:'inherit'}} type="password" placeholder="Password" value={password} onChange={(e)=>setPassword(e.target.value)}/>
          </div>
          <button style={{width:'100%',height:58,borderRadius:999,border:'none',fontSize:16,fontWeight:800,cursor:'pointer',background:'linear-gradient(135deg,#E15BFF 0%,#BF00FF 55%,#8A00B8 100%)',color:'white',boxShadow:'0 0 40px rgba(191,0,255,0.4)',opacity:loading||!email.trim()||!password.trim()?0.5:1,fontFamily:'inherit'}} onClick={handleSignIn} disabled={loading||!email.trim()||!password.trim()}>{loading?'Signing in...':'Sign in'}</button>
          <button type="button" onClick={handleForgotPassword} style={{background:'transparent',border:'none',color:'#BF00FF',fontSize:13,cursor:'pointer',fontFamily:'inherit'}}>Forgot password?</button>
          <div style={{minHeight:20,color:'#E7B5FF',fontSize:14,textAlign:'center'}}>{message}</div>
        </div>

        <div style={{height:1,width:'100%',background:'rgba(191,0,255,0.15)'}}/>

        <div style={{textAlign:'center',display:'flex',flexDirection:'column',gap:10,color:'rgba(246,238,255,0.45)',fontSize:13}}>
          <div>No account? <Link to="/owner-signup" style={{color:'#BF00FF',textDecoration:'none',fontWeight:700}}>Create club account</Link></div>
          <div>Member? <Link to="/signin" style={{color:'#BF00FF',textDecoration:'none',fontWeight:700}}>Member sign in</Link></div>
          <div><Link to="/how-it-works?for=owner" style={{color:'#BF00FF',textDecoration:'none',fontWeight:700}}>How it works</Link></div>
        </div>
      </div>
    </div>
  )
}
