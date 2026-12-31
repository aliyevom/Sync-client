import React, { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { 
  Settings as SettingsIcon, 
  X, 
  Lock, 
  Bot, 
  Brain, 
  Info,
  FileText,
  Database,
  RefreshCw,
  CheckCircle,
  XCircle,
  Mic,
  Monitor,
  Fingerprint,
  Scale,
  Building2,
  User,
  Briefcase,
  AudioWaveform,
  Users,
  Folder
} from 'lucide-react';

function packVisual(id = '') {
  const key = String(id).toLowerCase();
  if (key === 'mlbofa') return { icon: Scale, tag: 'Case' };
  if (key === 'n1') return { icon: Building2, tag: 'Work' };
  if (key === 'u1') return { icon: User, tag: 'Deal' };
  if (key === 'u2') return { icon: Briefcase, tag: 'Role' };
  if (key === 'c1') return { icon: AudioWaveform, tag: 'Voice' };
  if (key.includes('l1')) return { icon: Users, tag: 'Family' };
  return { icon: Folder, tag: 'Pack' };
}

const MEETING_MODES = [
  {
    id: 'one-on-one',
    label: '1:1 Meeting',
    description: 'Use your laptop microphone. No screen or tab selection required.',
    icon: Mic
  },
  {
    id: 'group',
    label: 'Group / Tab Meeting',
    description: 'Share a browser tab or screen to capture meeting audio.',
    icon: Monitor
  }
];

const AI_AGENTS = [
  {
    id: 'MEETING_ANALYST',
    name: 'Meeting Analyst',
    description: 'Analyzes conversations for actionable insights, decisions, and team context',
    icon: Bot,
    color: 'text-blue-600',
    features: ['Action items', 'Key decisions', 'Team dynamics', 'Meeting summaries']
  }
  // Other agents (ONBOARDING_ASSISTANT, TECHNICAL_ARCHITECT, ACTION_TRACKER, SPOKEN_RESPONDER) 
  // are kept in backend but hidden from UI
];

function Settings({ 
  selectedService, 
  setSelectedService, 
  currentStep, 
  setCurrentStep, 
  isProviderLocked,
  selectedAgent = 'MEETING_ANALYST',
  onAgentChange,
  meetingMode = 'one-on-one',
  setMeetingMode,
  roomContext,
  socket,
  roomId,
  onRAGAuthChange
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('provider');
  const [teamContext, setTeamContext] = useState(null);
  const [documentHealth, setDocumentHealth] = useState(null);
  const [stackHealth, setStackHealth] = useState(null);
  const [isProcessingDocs, setIsProcessingDocs] = useState(false);
  const [selectedBuckets, setSelectedBuckets] = useState([]); // pack ids; empty = every indexed pack
  const [ragPassword, setRagPassword] = useState('');
  const [ragAuthenticated, setRagAuthenticated] = useState(() => {
    // Check if already authenticated in this session
    return localStorage.getItem('rag_authenticated') === 'true';
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [newDocumentName, setNewDocumentName] = useState('');

  const handleFileChange = (event) => {
    setSelectedFile(event.target.files[0]);
  };

  const handleUploadToL1Ftemp = async () => {
    if (!selectedFile) {
      alert('Please select a file to upload.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('bucket', 'L1-F_temp');
    if (newDocumentName) {
      formData.append('documentName', newDocumentName);
    }

    try {
      const response = await fetch(`${serverBaseUrl()}/api/upload-document`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        alert('Document uploaded successfully!');
        setSelectedFile(null);
        setNewDocumentName('');
      } else {
        alert('Failed to upload document.');
      }
    } catch (error) {
      console.error('Error uploading document:', error);
      alert('Error uploading document.');
    }
  };
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);

  // Dynamic prompt profiles loaded from Google Cloud
  const [promptProfiles, setPromptProfiles] = useState([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [activeProfileId, setActiveProfileId] = useState(() => {
    try { return localStorage.getItem('prompt_profile_id') || ''; } catch { return ''; }
  });

  const serverBaseUrl = () => process.env.REACT_APP_SERVER_URL || 'http://localhost:5002';

  const fetchPromptProfiles = async (force = false) => {
    setLoadingProfiles(true);
    try {
      if (force) {
        await fetch(`${serverBaseUrl()}/api/prompt-profiles/refresh`, { method: 'POST' }).catch(() => {});
      }
      const res = await fetch(`${serverBaseUrl()}/api/prompt-profiles`);
      const data = await res.json();
      setPromptProfiles(Array.isArray(data.profiles) ? data.profiles : []);
    } catch (err) {
      console.error('Error fetching prompt profiles:', err);
      setPromptProfiles([]);
    } finally {
      setLoadingProfiles(false);
    }
  };

  const handleProfileSelect = (profileId) => {
    setActiveProfileId(profileId);
    try { localStorage.setItem('prompt_profile_id', profileId || ''); } catch (_) {}
    const currentRoomId = roomId || socket?.id;
    if (socket && currentRoomId) {
      socket.emit('select_prompt_profile', { roomId: currentRoomId, profileId: profileId || null });
    }
  };

  // Fetch profiles when the AI Agent tab opens; re-apply persisted selection
  useEffect(() => {
    if (activeTab === 'agent') {
      fetchPromptProfiles(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Re-apply persisted profile to the room once socket is ready
  useEffect(() => {
    if (socket && activeProfileId) {
      const currentRoomId = roomId || socket?.id;
      if (currentRoomId) {
        socket.emit('select_prompt_profile', { roomId: currentRoomId, profileId: activeProfileId });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket]);

  useEffect(() => {
    if (socket && roomId && activeTab === 'context') {
      socket.emit('get_room_context', roomId);
      
      const handleRoomContext = (context) => {
        setTeamContext(context);
      };
      
      socket.on('room_context', handleRoomContext);
      
      return () => {
        socket.off('room_context', handleRoomContext);
      };
    }
    
    // Fetch document health when Documents tab is active
    if (activeTab === 'documents') {
      fetchDocumentHealth();
    }
    if (activeTab === 'provider' || isOpen) {
      fetchStackHealth();
    }
  }, [socket, roomId, activeTab, isOpen]);

  const fetchStackHealth = async () => {
    try {
      const res = await fetch(`${serverBaseUrl()}/api/ai-health`);
      setStackHealth(await res.json());
    } catch (error) {
      console.error('Error fetching AI stack:', error);
    }
  };

  const fetchDocumentHealth = async () => {
    try {
      const serverUrl = process.env.REACT_APP_SERVER_URL || 'http://localhost:5002';
      const response = await fetch(`${serverUrl}/api/document-health`);
      const data = await response.json();
      setDocumentHealth(data);
    } catch (error) {
      console.error('Error fetching document health:', error);
      setDocumentHealth({ error: 'Failed to fetch document status' });
    }
  };

  const handleProcessDocuments = async () => {
    setIsProcessingDocs(true);
    try {
      const serverUrl = process.env.REACT_APP_SERVER_URL || 'http://localhost:5002';
      const response = await fetch(`${serverUrl}/api/process-documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selectedBuckets.length ? { buckets: selectedBuckets } : {})
      });
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to process documents');
      }

      let processing = result;
      if (result.started || result.running) {
        for (let i = 0; i < 240; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          const healthRes = await fetch(`${serverUrl}/api/document-health`);
          const health = await healthRes.json();
          setDocumentHealth(health);
          processing = health.processing || {};
          if (!processing.running) break;
        }
      }
      
      if (processing.jobError) {
        throw new Error(processing.jobError);
      }
      alert(processing.jobMessage || `Processed ${processing.totalDocuments || result.totalDocuments || 0} documents with ${processing.totalChunks || result.totalChunks || 0} chunks`);
      await fetchDocumentHealth();
    } catch (error) {
      alert('Error processing documents: ' + error.message);
    } finally {
      setIsProcessingDocs(false);
    }
  };

  // Verify password (simple comparison)
  // IMPORTANT: REACT_APP_* values are bundled into the client and are NOT secrets.
  // Use this only as a UX gate, not real security.
  const verifyPassword = async (password) => {
    const correctPassword = process.env.REACT_APP_RAG_PASSWORD;

    // If no password is configured, always fail and log a warning in dev.
    if (!correctPassword) {
      if (process.env.NODE_ENV === 'development') {
        console.warn('[RAG] REACT_APP_RAG_PASSWORD is not set – password check will always fail.');
      }
      return false;
    }

    return password === correctPassword;
  };

  const handleLogout = () => {
    setRagAuthenticated(false);
    localStorage.removeItem('rag_authenticated');
    setShowPasswordPrompt(false);
    if (onRAGAuthChange) {
      onRAGAuthChange(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    const isValid = await verifyPassword(ragPassword);
    if (isValid) {
      setRagAuthenticated(true);
      localStorage.setItem('rag_authenticated', 'true');
      setShowPasswordPrompt(false);
      setRagPassword('');
      if (onRAGAuthChange) {
        onRAGAuthChange(true);
      }
    } else {
      alert('Incorrect password. Document-Enhanced AI Analysis will remain disabled.');
      setRagPassword('');
    }
  };

  // Notify parent of authentication status on mount
  useEffect(() => {
    if (onRAGAuthChange) {
      onRAGAuthChange(ragAuthenticated);
    }
  }, [ragAuthenticated, onRAGAuthChange]);

  const handleDocumentsTabClick = () => {
    if (!ragAuthenticated) {
      setShowPasswordPrompt(true);
    }
    setActiveTab('documents');
  };

  const emitBucketSelection = (next) => {
    const currentRoomId = roomId || socket?.id;
    if (socket && currentRoomId) {
      console.log(`[CLIENT] Selecting buckets: ${JSON.stringify(next)} for room: ${currentRoomId}`);
      socket.emit('select_document_bucket', { roomId: currentRoomId, bucket: next, buckets: next });
    } else {
      console.warn(`[X] [CLIENT] Cannot select bucket: socket=${!!socket}, roomId=${currentRoomId}`);
    }
    if (next.includes('c1')) {
      handleProfileSelect('c1');
    }
  };

  const handleBucketToggle = (bucketId) => {
    const next = selectedBuckets.includes(bucketId)
      ? selectedBuckets.filter((id) => id !== bucketId)
      : [...selectedBuckets, bucketId];
    setSelectedBuckets(next);
    emitBucketSelection(next);
  };

  const handleServiceSelect = (service) => {
    setSelectedService(service === 'speechmatics' ? 'elevenlabs' : service);
    setCurrentStep('recording');
  };

  useEffect(() => {
    if (selectedService === 'speechmatics') {
      setSelectedService('elevenlabs');
    }
  }, [selectedService, setSelectedService]);

  const handleAgentSelect = (agentId) => {
    if (onAgentChange) {
      onAgentChange(agentId);
    }
    if (socket && roomId) {
      socket.emit('switch_agent', { roomId, agentType: agentId });
    }
  };

  const tabs = [
    { id: 'provider', label: 'Speech Provider', icon: SettingsIcon },
    { id: 'agent', label: 'AI Agent', icon: Bot },
    { id: 'documents', label: 'Documents', icon: FileText }
    // Team Context tab removed from UI but logic kept in backend
  ];

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setIsOpen(true)}
        aria-label="Settings"
      >
        <SettingsIcon className="h-5 w-5" />
      </Button>

      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-start justify-center pt-20 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <Card className="w-full max-w-2xl mx-4 my-8">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Settings</CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              {/* Tabs */}
              <div className="flex gap-2 mt-4">
                {tabs.map((tab) => (
                  <Button
                    key={tab.id}
                    variant={activeTab === tab.id ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      if (tab.id === 'documents') {
                        handleDocumentsTabClick();
                      } else {
                        setActiveTab(tab.id);
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            
            <CardContent>
              {/* Provider Tab */}
              {activeTab === 'provider' && (
                <>
                  <CardDescription className="mb-4">
                    Choose how you want to capture audio for this session
                  </CardDescription>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
                    {MEETING_MODES.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        className={`
                          p-4 rounded-lg border-2 transition-all text-left
                          ${meetingMode === mode.id
                            ? 'border-primary bg-primary/10'
                            : 'border-border hover:border-primary/50'}
                          ${currentStep === 'transcribing' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                        `}
                        onClick={() => setMeetingMode?.(mode.id)}
                        disabled={currentStep === 'transcribing'}
                      >
                        <div className="flex items-start gap-3">
                          <mode.icon className="h-5 w-5 mt-0.5 text-primary" />
                          <div>
                            <p className="font-medium">{mode.label}</p>
                            <p className="text-xs text-muted-foreground mt-1">{mode.description}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  <CardDescription className="mb-6">
                    Choose your preferred speech-to-text service
                  </CardDescription>
                  <div className="grid grid-cols-3 gap-4">
                    <button
                      className={`
                        relative p-6 rounded-lg border-2 transition-all
                        border-border opacity-60 cursor-not-allowed
                      `}
                      disabled
                    >
                      <img 
                        src="/images/gcp.png" 
                        alt="Google Cloud Platform"
                        className="w-full h-20 object-contain mb-2"
                      />
                      <p className="text-sm font-medium">Google Cloud</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Unavailable
                      </p>
                    </button>

                    <button
                      className={`
                        relative p-6 rounded-lg border-2 transition-all
                        ${selectedService === 'elevenlabs' || selectedService === 'speechmatics'
                          ? 'border-primary bg-primary/10' 
                          : 'border-border hover:border-primary/50'}
                        ${currentStep === 'transcribing' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                      `}
                      onClick={() => handleServiceSelect('elevenlabs')}
                      disabled={currentStep === 'transcribing'}
                    >
                      <Badge className="absolute top-2 right-2" variant="secondary">Default</Badge>
                      <div className="w-full h-20 mb-2 flex items-center justify-center">
                        <AudioWaveform className="h-12 w-12 text-fuchsia-300" />
                      </div>
                      <p className="text-sm font-medium">ElevenLabs Scribe</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        scribe_v3_live · Claude Sonnet 5.6
                      </p>
                    </button>

                    <button
                      className={`
                        relative p-6 rounded-lg border-2 transition-all
                        border-border opacity-60 cursor-not-allowed
                      `}
                      disabled
                    >
                      <Badge className="absolute top-2 right-2" variant="outline">Retired</Badge>
                      <div className="w-full h-20 mb-2 flex items-center justify-center">
                        <Fingerprint className="h-12 w-12 text-muted-foreground" />
                      </div>
                      <p className="text-sm font-medium">Speechmatics</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Replaced by ElevenLabs
                      </p>
                    </button>

                    <button
                      className={`
                        relative p-6 rounded-lg border-2 transition-all
                        border-border opacity-60 cursor-not-allowed
                      `}
                      disabled
                    >
                      <img 
                        src="/images/openai.png" 
                        alt="OpenAI"
                        className="w-full h-20 object-contain mb-2"
                      />
                      <p className="text-sm font-medium">OpenAI Whisper</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Unavailable
                      </p>
                    </button>

                    <button
                      className={`
                        relative p-6 rounded-lg border-2 transition-all
                        ${selectedService === 'deepgram' 
                          ? 'border-primary bg-primary/10' 
                          : 'border-border hover:border-primary/50'}
                        ${currentStep === 'transcribing' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                      `}
                      onClick={() => handleServiceSelect('deepgram')}
                      disabled={currentStep === 'transcribing'}
                    >
                      <Badge className="absolute top-2 right-2" variant="secondary">Available</Badge>
                      <img 
                        src="/images/deepgram.svg" 
                        alt="Deepgram"
                        className="w-full h-20 object-contain mb-2"
                      />
                      <p className="text-sm font-medium">Deepgram</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Low latency • High accuracy • Diarization
                      </p>
                    </button>
                  </div>

                  <div className="mt-6 p-4 bg-muted rounded-lg space-y-2">
                    <h4 className="font-medium flex items-center gap-2">
                      <Brain className="h-4 w-4" />
                      Live stack
                    </h4>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Speech-to-text</span>
                      <span className="font-mono">{stackHealth?.stt?.model || 'scribe_v3_live'}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Live / RAG</span>
                      <span className="font-mono">{stackHealth?.models?.live || 'anthropic/claude-sonnet-5.6'}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Coach</span>
                      <span className="font-mono">{stackHealth?.models?.coach || 'google/gemini-helium'}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Code / design</span>
                      <span className="font-mono">{stackHealth?.models?.code || 'openai/gpt-6.3-astra'}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Analysis</span>
                      <span className="font-mono">{stackHealth?.models?.analysis || 'openai/gpt-6.2-sol'}</span>
                    </div>
                  </div>

                  {currentStep === 'transcribing' && (
                    <div className="mt-4 p-4 bg-muted rounded-lg flex items-center gap-2">
                      <Lock className="h-4 w-4 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        Provider selection locked during transcription
                      </p>
                    </div>
                  )}
                </>
              )}

              {/* AI Agent Tab */}
              {activeTab === 'agent' && (
                <>
                  <CardDescription className="mb-6">
                    Select an AI agent based on your meeting type and goals
                  </CardDescription>
                  <div className="space-y-3">
                    {AI_AGENTS.map((agent) => (
                      <button
                        key={agent.id}
                        className={`
                          w-full p-4 rounded-lg border-2 transition-all text-left
                          ${selectedAgent === agent.id 
                            ? 'border-primary bg-primary/10' 
                            : 'border-border hover:border-primary/50'}
                        `}
                        onClick={() => handleAgentSelect(agent.id)}
                      >
                        <div className="flex items-start gap-3">
                          <agent.icon className={`h-6 w-6 mt-0.5 ${agent.color}`} />
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <h4 className="font-medium">{agent.name}</h4>
                              {selectedAgent === agent.id && (
                                <Badge variant="default" className="text-xs">Active</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">
                              {agent.description}
                            </p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {agent.features.map((feature, idx) => (
                                <Badge key={idx} variant="secondary" className="text-xs">
                                  {feature}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  
                  {/* Conversation Style — dynamic prompt profiles from Google Cloud */}
                  <div className="mt-6 p-4 bg-muted rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium flex items-center gap-2">
                        <Database className="h-4 w-4" />
                        Conversation Style
                      </h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => fetchPromptProfiles(true)}
                        disabled={loadingProfiles}
                      >
                        <RefreshCw className={loadingProfiles ? "animate-spin mr-2 h-4 w-4" : "mr-2 h-4 w-4"} />
                        Refresh from Cloud
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">
                      Loaded from Google Cloud. The selected style dynamically re-shapes how AI Analysis, Code Deep Dive, and System Design respond — without changing app code.
                    </p>

                    <div className="space-y-3">
                      {/* Default (built-in) */}
                      <Card
                        className={`cursor-pointer ${activeProfileId === '' ? 'border-primary ring-2 ring-primary/50' : ''}`}
                        onClick={() => handleProfileSelect('')}
                      >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <CardTitle className="text-sm font-medium">
                            Default (built-in)
                          </CardTitle>
                          {activeProfileId === '' && <CheckCircle className="h-4 w-4 text-primary" />}
                        </CardHeader>
                        <CardContent>
                          <p className="text-xs text-muted-foreground">
                            Use the app's built-in agent prompts.
                          </p>
                        </CardContent>
                      </Card>

                      {/* New Interview Style */}
                      {promptProfiles.find(p => p.id === 'interview') && (
                        <Card
                          className={`cursor-pointer ${activeProfileId === 'interview' ? 'border-primary ring-2 ring-primary/50' : ''}`}
                          onClick={() => handleProfileSelect('interview')}
                        >
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                              Interview (detailed answers)
                              {activeProfileId === 'interview' && <CheckCircle className="h-4 w-4 text-primary" />}
                              <Badge variant="outline" className="text-xs ml-2">Active</Badge>
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <p className="text-xs text-muted-foreground">
                              Optimized for capturing detailed answers during interviews, allowing the system to add notes to L1-F_temp.
                            </p>
                          </CardContent>
                        </Card>
                      )}

                      {promptProfiles.filter(p => p.id !== 'interview').map(profile => (
                        <Card
                          key={profile.id}
                          className={`cursor-pointer ${activeProfileId === profile.id ? 'border-primary ring-2 ring-primary/50' : ''}`}
                          onClick={() => handleProfileSelect(profile.id)}
                        >
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                              {profile.name}
                              {activeProfileId === profile.id && <CheckCircle className="h-4 w-4 text-primary" />}
                              <Badge variant="outline" className="text-xs ml-2">Active</Badge>
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <p className="text-xs text-muted-foreground">
                              {profile.description}
                            </p>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                  </div>

                  <div className="mt-6 p-4 bg-muted rounded-lg">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-muted-foreground mt-0.5" />
                      <div className="text-sm text-muted-foreground">
                        <p className="font-medium mb-1">About Meeting Analyst:</p>
                        <p>
                          Meeting Analyst provides comprehensive analysis of your conversations, 
                          identifying key decisions, action items, and team dynamics to help you 
                          stay organized and productive.
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Team Context Tab - Removed from UI but logic kept in backend */}

              {/* Documents Tab */}
              {activeTab === 'documents' && (
                <>
                  <CardDescription className="mb-6">
                    Document knowledge base powered by Qwen3 Embeddings and GCS
                  </CardDescription>
                  
                  {/* Password Protection */}
                  {showPasswordPrompt && !ragAuthenticated && (
                    <div className="mb-6 p-4 bg-muted rounded-lg border-2 border-purple-500/30">
                      <div className="flex items-center gap-2 mb-3">
                        <Lock className="h-5 w-5 text-purple-400" />
                        <h4 className="font-semibold">Password Required</h4>
                      </div>
                      <p className="text-sm text-muted-foreground mb-4">
                        Enter password to enable Document-Enhanced AI Analysis
                      </p>
                      <form onSubmit={handlePasswordSubmit} className="space-y-3">
                        <input
                          type="password"
                          value={ragPassword}
                          onChange={(e) => setRagPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full px-3 py-2 bg-background border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Button type="submit" size="sm" className="bg-purple-600 hover:bg-purple-700">
                            Unlock
                          </Button>
                          <Button 
                            type="button" 
                            variant="outline" 
                            size="sm"
                            onClick={() => {
                              setShowPasswordPrompt(false);
                              setRagPassword('');
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {ragAuthenticated && (
                    <div className="mb-4 p-2 bg-green-950/20 border border-green-500/30 rounded-md flex items-center justify-between">
                      <p className="text-xs text-green-300 flex items-center gap-2">
                        <CheckCircle className="h-3 w-3" />
                        Document-Enhanced AI Analysis enabled
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleLogout}
                        className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive"
                      >
                        Logout
                      </Button>
                    </div>
                  )}
                  
                  {ragAuthenticated && documentHealth ? (
                    <div className="space-y-4">
                      {/* GCS Status */}
                      <div className="p-4 bg-muted rounded-lg">
                        <h4 className="font-medium flex items-center gap-2 mb-3">
                          <Database className="h-4 w-4" />
                          Google Cloud Storage
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Status</span>
                            <Badge variant={documentHealth.gcs?.enabled ? "default" : "destructive"}>
                              {documentHealth.gcs?.enabled ? (
                                <><CheckCircle className="h-3 w-3 mr-1" />Connected</>
                              ) : (
                                <><XCircle className="h-3 w-3 mr-1" />Disconnected</>
                              )}
                            </Badge>
                          </div>
                          {documentHealth.gcs?.enabled && (
                            <>
                              <div className="flex items-center justify-between">
                                <span className="text-sm text-muted-foreground">Project ID</span>
                                <span className="text-sm font-mono">{documentHealth.gcs.projectId}</span>
                              </div>
                              {(documentHealth.gcs.bucketList?.length
                                ? documentHealth.gcs.bucketList
                                : Object.entries(documentHealth.gcs.buckets || {}).map(([id, name]) => ({
                                    id,
                                    name,
                                    label: String(id).toUpperCase()
                                  }))
                              ).map((bucket) => (
                                <div key={bucket.id || bucket.name} className="flex items-center justify-between">
                                  <span className="text-sm text-muted-foreground">Bucket {bucket.label || bucket.id}</span>
                                  <span className="text-sm font-mono">{bucket.name}</span>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Document Bucket Selection for RAG */}
                      <div className="p-4 bg-muted rounded-lg">
                        <h4 className="font-medium flex items-center gap-2 mb-3">
                          <FileText className="h-4 w-4" />
                          Knowledge packs
                        </h4>
                        <p className="text-sm text-muted-foreground mb-3">
                          Tap a card to answer from that pack. Select one or several. Live analysis follows the notes, not Speaker Coach.
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                          {(documentHealth.gcs?.bucketList || []).map((bucket) => {
                            const checked = selectedBuckets.includes(bucket.id);
                            const visual = packVisual(bucket.id);
                            const Icon = visual.icon;
                            return (
                              <button
                                key={bucket.id}
                                type="button"
                                onClick={() => handleBucketToggle(bucket.id)}
                                className={`text-left rounded-2xl border p-3 transition-all active:scale-[0.97] ${
                                  checked
                                    ? 'border-fuchsia-400/80 bg-fuchsia-500/15 shadow-lg shadow-fuchsia-500/10'
                                    : 'border-border bg-background hover:bg-muted/50'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <Icon className={`h-5 w-5 ${checked ? 'text-fuchsia-300' : 'text-muted-foreground'}`} />
                                  <span className={`h-5 w-5 rounded-full border ${checked ? 'border-fuchsia-300 bg-fuchsia-400' : 'border-muted-foreground/40'}`} />
                                </div>
                                <div className="mt-3 font-semibold">{bucket.label}</div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  <Badge variant="outline" className="text-[10px]">{visual.tag}</Badge>
                                  {checked && <Badge className="text-[10px] bg-fuchsia-600">Live</Badge>}
                                </div>
                                <div className="mt-2 font-mono text-[11px] text-muted-foreground truncate">{bucket.name}</div>
                              </button>
                            );
                          })}
                        </div>
                        {selectedBuckets.includes('L1-F_temp') && (
                          <div className="mt-4 p-3 border rounded-lg bg-background">
                            <h5 className="font-medium mb-2">Upload to L1-F_temp</h5>
                            <input
                              type="file"
                              className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/20 file:text-primary-foreground hover:file:bg-primary/30"
                              onChange={handleFileChange}
                            />
                            <Input
                              type="text"
                              placeholder="Optional: Enter a name for the document"
                              value={newDocumentName}
                              onChange={(e) => setNewDocumentName(e.target.value)}
                              className="mt-2"
                            />
                            <Button
                              onClick={handleUploadToL1Ftemp}
                              disabled={!selectedFile}
                              className="mt-2 w-full"
                            >
                              Upload Document
                            </Button>
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground mt-2">
                          {selectedBuckets.length
                            ? <>Currently answering from: <strong>{selectedBuckets.join(' + ')}</strong></>
                            : 'None selected — Speaker Coach across every indexed pack.'}
                        </p>
                      </div>

                      {/* Embeddings Status */}
                      <div className="p-4 bg-muted rounded-lg">
                        <h4 className="font-medium flex items-center gap-2 mb-3">
                          <Brain className="h-4 w-4" />
                          Embedding Model
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Provider</span>
                            <Badge variant="outline">{documentHealth.embeddings?.provider}</Badge>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Model</span>
                            <span className="text-sm font-mono">{documentHealth.embeddings?.model}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Dimensions</span>
                            <span className="text-sm">{documentHealth.embeddings?.dimensions}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">API Key</span>
                            <Badge variant={documentHealth.embeddings?.configured ? "default" : "destructive"}>
                              {documentHealth.embeddings?.configured ? 'Configured' : 'Missing'}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      {/* Vector DB Status */}
                      <div className="p-4 bg-muted rounded-lg">
                        <h4 className="font-medium flex items-center gap-2 mb-3">
                          <Database className="h-4 w-4" />
                          Vector Database
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Type</span>
                            <Badge variant="outline" className="capitalize">
                              {documentHealth.vectorDb?.type}
                            </Badge>
                          </div>
                          {documentHealth.vectorDb?.type !== 'memory' && (
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-muted-foreground">URL</span>
                              <span className="text-sm font-mono">{documentHealth.vectorDb?.url}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Collection</span>
                            <span className="text-sm font-mono">{documentHealth.vectorDb?.collection}</span>
                          </div>
                          {documentHealth.vectorDb?.documentsCount !== 'N/A' && (
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-muted-foreground">Documents</span>
                              <Badge>{documentHealth.vectorDb?.documentsCount}</Badge>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Processing Status */}
                      <div className="p-4 bg-muted rounded-lg">
                        <h4 className="font-medium flex items-center gap-2 mb-3">
                          <FileText className="h-4 w-4" />
                          Processing Status
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Last Processed</span>
                            <span className="text-sm">
                              {documentHealth.processing?.lastProcessed 
                                ? new Date(documentHealth.processing.lastProcessed).toLocaleString()
                                : 'Never'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Total Documents</span>
                            <Badge>{documentHealth.processing?.totalDocuments || 0}</Badge>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Total Chunks</span>
                            <Badge>{documentHealth.processing?.totalChunks || 0}</Badge>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Auto Processing</span>
                            <Badge variant={documentHealth.processing?.autoProcessing ? "success" : "secondary"}>
                              {documentHealth.processing?.autoProcessing ? 'Enabled' : 'Disabled'}
                            </Badge>
                          </div>
                          {documentHealth.processing?.autoProcessing && (
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-muted-foreground">Schedule</span>
                              <span className="text-sm font-mono">{documentHealth.processing?.schedule}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Recent Documents (show only a small sample to avoid huge lists) */}
                      {documentHealth.processing?.recentDocuments?.length > 0 && (
                        <div className="p-4 bg-muted rounded-lg">
                          <h4 className="font-medium flex items-center gap-2 mb-3">
                            <FileText className="h-4 w-4" />
                            Recently Processed
                          </h4>
                          {(() => {
                            const recentDocs = documentHealth.processing.recentDocuments || [];
                            const maxToShow = 5;
                            const visibleDocs = recentDocs.slice(0, maxToShow);
                            const hiddenCount = Math.max(0, recentDocs.length - visibleDocs.length);

                            return (
                              <>
                                <div className="space-y-2">
                                  {visibleDocs.map((doc, idx) => (
                                    <div key={idx} className="text-sm p-2 bg-background rounded border">
                                      <div className="flex items-center justify-between">
                                        <span className="font-medium truncate max-w-[55%]">{doc.filename}</span>
                                        <Badge variant="outline" className="text-xs">
                                          {doc.chunks} chunks
                                        </Badge>
                                      </div>
                                      <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground">
                                        <span className="truncate max-w-[55%]">{doc.bucket}</span>
                                        <span>{new Date(doc.processedAt).toLocaleString()}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                {hiddenCount > 0 && (
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    +{hiddenCount} more documents recently processed
                                  </p>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}

                      {/* Manual Processing Button */}
                      <div className="pt-4 border-t">
                        <Button 
                          onClick={handleProcessDocuments}
                          disabled={isProcessingDocs || !documentHealth.gcs?.enabled}
                          className="w-full"
                        >
                          {isProcessingDocs ? (
                            <>
                              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                              Processing Documents...
                            </>
                          ) : (
                            <>
                              <RefreshCw className="h-4 w-4 mr-2" />
                              Process Documents Now
                            </>
                          )}
                        </Button>
                        <p className="text-xs text-muted-foreground mt-2 text-center">
                          Manually trigger document processing from GCS buckets
                        </p>
                      </div>
                    </div>
                  ) : ragAuthenticated ? (
                    <div className="flex items-center justify-center py-12">
                      <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  ) : null}

                  {/* Info Box */}
                  <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 mt-0.5" />
                      <div className="text-sm text-blue-900 dark:text-blue-100">
                        <p className="font-medium mb-1">About Document Knowledge Base</p>
                        <p className="mb-2">
                          Upload PDFs, TXT, and MD files to your GCS buckets. The system uses 
                          Qwen3 Embedding 8B to semantically index your documents.
                        </p>
                        <p>
                          During meetings, the AI will automatically search relevant documents and 
                          use them as authoritative sources when topics match your documentation.
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

export default Settings; 
