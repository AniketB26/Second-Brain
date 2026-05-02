import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  useEffect(() => {
    const token = params.get('token');
    if (token) {
      localStorage.setItem('sb_token', token);
      navigate('/');
    } else {
      navigate('/login?error=auth_failed');
    }
  }, [params, navigate]);

  return (
    <div className="auth-callback">
      <p>Authenticating...</p>
    </div>
  );
}
