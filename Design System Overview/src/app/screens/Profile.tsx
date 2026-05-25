import { useState } from 'react';
import { Camera, Mail, User, Calendar, Shield, LogOut, Edit2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import BottomNav from '../components/BottomNav';

export default function Profile() {
  const navigate = useNavigate();
  const [name, setName] = useState(localStorage.getItem('userName') || 'John Doe');
  const [email] = useState(localStorage.getItem('userEmail') || 'john@example.com');
  const [isEditing, setIsEditing] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    navigate('/login');
  };

  const handleSave = () => {
    localStorage.setItem('userName', name);
    setIsEditing(false);
  };

  const stats = [
    { label: 'Security Score', value: '74/100', color: 'text-warning' },
    { label: 'Total Monitors', value: '15', color: 'text-primary' },
    { label: 'Vault Items', value: '43', color: 'text-success' },
    { label: 'Member Since', value: 'Jan 2024', color: 'text-muted' },
  ];

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-medium text-foreground">Profile</h1>
          <button
            onClick={handleLogout}
            className="px-4 py-2 rounded-[10px] bg-destructive text-destructive-foreground font-medium flex items-center gap-2 hover:opacity-90 transition-opacity"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>

        <div className="bg-card rounded-[14px] p-6">
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary to-[var(--gradient-end)] flex items-center justify-center text-3xl font-medium text-white">
                {name.charAt(0).toUpperCase()}
              </div>
              <button className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                <Camera size={16} />
              </button>
            </div>

            {isEditing ? (
              <div className="w-full max-w-xs space-y-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2 bg-input-background rounded-[10px] text-foreground border-2 border-primary outline-none"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSave}
                    className="flex-1 py-2 rounded-[10px] bg-primary text-primary-foreground font-medium"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setName(localStorage.getItem('userName') || 'John Doe');
                      setIsEditing(false);
                    }}
                    className="flex-1 py-2 rounded-[10px] bg-card-surface2 text-foreground font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center">
                <div className="flex items-center gap-2 justify-center">
                  <h2 className="text-xl font-medium text-foreground">{name}</h2>
                  <button
                    onClick={() => setIsEditing(true)}
                    className="w-6 h-6 rounded-full bg-card-surface2 flex items-center justify-center text-muted hover:text-primary transition-colors"
                  >
                    <Edit2 size={12} />
                  </button>
                </div>
                <p className="text-muted text-sm mt-1">{email}</p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-card rounded-[14px] p-4">
              <div className="text-muted text-sm mb-2">{stat.label}</div>
              <div className={`text-2xl font-medium ${stat.color}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div className="bg-card rounded-[14px] overflow-hidden">
          <h3 className="text-foreground font-medium p-4 border-b border-border">
            Account Information
          </h3>
          <div className="divide-y divide-border">
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center">
                <User size={20} className="text-primary" />
              </div>
              <div className="flex-1">
                <div className="text-muted text-xs">Full Name</div>
                <div className="text-foreground font-medium">{name}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center">
                <Mail size={20} className="text-success" />
              </div>
              <div className="flex-1">
                <div className="text-muted text-xs">Email Address</div>
                <div className="text-foreground font-medium">{email}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center">
                <Calendar size={20} className="text-warning" />
              </div>
              <div className="flex-1">
                <div className="text-muted text-xs">Member Since</div>
                <div className="text-foreground font-medium">January 15, 2024</div>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-lg bg-card-surface2 flex items-center justify-center">
                <Shield size={20} className="text-primary" />
              </div>
              <div className="flex-1">
                <div className="text-muted text-xs">Account Status</div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-success animate-pulse" />
                  <span className="text-success font-medium">Active</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-primary to-[var(--gradient-end)] rounded-[14px] p-[2px]">
          <div className="bg-card rounded-[14px] p-6">
            <h3 className="text-foreground font-medium mb-2">Premium Features</h3>
            <p className="text-muted text-sm mb-4">
              Upgrade to Pro for unlimited monitors, advanced security alerts, and priority support.
            </p>
            <button className="w-full py-3 rounded-[10px] bg-primary text-primary-foreground font-medium">
              Upgrade to Pro
            </button>
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
