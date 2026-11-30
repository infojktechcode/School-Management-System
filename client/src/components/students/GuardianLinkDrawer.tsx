import { useState, useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Search, UserPlus, Link, Unlink } from 'lucide-react';
import { api } from '@/lib/axios';
import { Guardian, StudentGuardian } from '@school-mgmt/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from '@/components/ui/drawer';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { Pagination } from '@/components/ui/pagination';

interface GuardianLinkDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId: string;
  selectedGuardian: Guardian | null;
  onSuccess: () => void;
}

export function GuardianLinkDrawer({ open, onOpenChange, studentId, selectedGuardian, onSuccess }: GuardianLinkDrawerProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [isPrimary, setIsPrimary] = useState(false);
  const [linkedGuardians, setLinkedGuardians] = useState<StudentGuardian[]>([]);

  // Fetch available guardians (not already linked)
  const { data: guardiansData, isLoading: guardiansLoading } = useQuery({
    queryKey: ['guardians', studentId, search, page],
    queryFn: () => api.get<{ data: Guardian[]; meta: any }>('/guardians', {
      params: { page, limit: 20, search, studentId: studentId },
    }).then(res => res.data),
    enabled: open,
  });

  // Fetch already linked guardians (cancelled if the drawer closes/unmounts)
  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    api
      .get(`/students/${studentId}`, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setLinkedGuardians(res.data.guardians || []);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error(err);
      });

    return () => controller.abort();
  }, [open, studentId]);

  const linkMutation = useMutation({
    mutationFn: (data: { studentId: string; guardianId: string; isPrimary: boolean }) => api.post('/guardians/link', data),
    onSuccess: () => {
      toast.success('Guardian linked successfully');
      onSuccess();
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to link guardian'),
  });

  const unlinkMutation = useMutation({
    mutationFn: (guardianId: string) => api.delete(`/guardians/${studentId}/${guardianId}`),
    onSuccess: () => {
      toast.success('Guardian unlinked');
      onSuccess();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to unlink guardian'),
  });

  const updateLinkMutation = useMutation({
    mutationFn: (data: { studentId: string; guardianId: string; isPrimary: boolean }) => api.patch(`/guardians/${data.studentId}/${data.guardianId}`, { isPrimary: data.isPrimary }),
    onSuccess: () => {
      toast.success('Link updated');
      onSuccess();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to update link'),
  });

  const handleLink = (guardian: Guardian) => {
    linkMutation.mutate({ studentId, guardianId: guardian.id, isPrimary });
  };

  const handleUnlink = (guardianId: string) => {
    if (confirm('Unlink this guardian from the student?')) {
      unlinkMutation.mutate(guardianId);
    }
  };

  const handlePrimaryChange = (guardianId: string, newPrimary: boolean) => {
    updateLinkMutation.mutate({ studentId, guardianId, isPrimary: newPrimary });
  };

  const isAlreadyLinked = (guardianId: string) => linkedGuardians.some(g => g.guardianId === guardianId);
  const linkedEntry = linkedGuardians.find(g => g.guardianId === selectedGuardian?.id);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="w-full sm:max-w-3xl">
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            {selectedGuardian ? 'Edit Guardian Link' : 'Link Guardian to Student'}
          </DrawerTitle>
          <DrawerDescription>
            {selectedGuardian
              ? `Manage the link between ${selectedGuardian.firstName} ${selectedGuardian.lastName} and this student.`
              : 'Search and select a guardian to link. You can set one guardian as primary contact.'}
          </DrawerDescription>
        </DrawerHeader>

        {selectedGuardian ? (
          // Edit existing link
          <DrawerContent className="p-6 space-y-6">
            <Card>
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                    <span className="text-xl font-semibold text-primary">
                      {selectedGuardian.firstName[0]}{selectedGuardian.lastName[0]}
                    </span>
                  </div>
                  <div>
                    <p className="font-semibold text-lg">{selectedGuardian.firstName} {selectedGuardian.lastName}</p>
                    <p className="text-gray-500">{selectedGuardian.relationship} • {selectedGuardian.phone}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Primary Contact</Label>
                  <Select value={linkedEntry?.isPrimary.toString() || 'false'} onValueChange={(v) => handlePrimaryChange(selectedGuardian.id, v === 'true')}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Yes (Primary)</SelectItem>
                      <SelectItem value="false">No</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-gray-500">
                    The primary guardian receives all communications and is the first point of contact.
                  </p>
                </div>
                <div className="border-t pt-4">
                  <Button variant="destructive" onClick={() => handleUnlink(selectedGuardian.id)} disabled={unlinkMutation.isPending}>
                    <Unlink className="w-4 h-4 mr-2" />
                    Unlink Guardian
                  </Button>
                </div>
              </CardContent>
            </Card>
          </DrawerContent>
        ) : (
          // Search and link new guardian
          <DrawerContent className="p-6 space-y-6">
            <Card>
              <CardContent className="pt-6 space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    placeholder="Search guardians by name, phone, email..."
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    className="pl-10"
                  />
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {guardiansLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
                    </div>
                  ) : guardiansData?.data.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <UserPlus className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                      <p>No available guardians found</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Relationship</TableHead>
                          <TableHead>Phone</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {guardiansData?.data.map((guardian) => {
                          const alreadyLinked = isAlreadyLinked(guardian.id);
                          return (
                            <TableRow key={guardian.id} className={alreadyLinked ? 'bg-gray-50' : ''}>
                              <TableCell className="font-medium">{guardian.firstName} {guardian.lastName}</TableCell>
                              <TableCell><Badge variant="secondary">{guardian.relationship}</Badge></TableCell>
                              <TableCell>{guardian.phone}</TableCell>
                              <TableCell>{guardian.email || '-'}</TableCell>
                              <TableCell className="text-right">
                                {alreadyLinked ? (
                                  <Badge variant="secondary">Already Linked</Badge>
                                ) : (
                                  <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => {
                                      setIsPrimary(false);
                                      handleLink(guardian);
                                    }}
                                    disabled={linkMutation.isPending}
                                  >
                                    <Link className="w-4 h-4 mr-1" />
                                    Link
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </div>

                {guardiansData && guardiansData.meta.totalPages > 1 && (
                  <Pagination
                    currentPage={page}
                    totalPages={guardiansData.meta.totalPages}
                    onPageChange={setPage}
                  />
                )}
              </CardContent>
            </Card>
          </DrawerContent>
        )}

        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={linkMutation.isPending || unlinkMutation.isPending}>
            {selectedGuardian ? 'Back to Search' : 'Cancel'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}